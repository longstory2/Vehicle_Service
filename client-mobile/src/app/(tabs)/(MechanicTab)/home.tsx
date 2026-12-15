import { useAuth } from "../../../../context/AuthContext";
import { Redirect, router, useFocusEffect, useNavigation } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "../../../../utils/api";
import { ActivityIndicator, Alert, ImageSourcePropType, Pressable, Text, TextInput, TouchableOpacity, View, Image, useWindowDimensions, Linking } from "react-native";
import * as Location from "expo-location";
import LeafletMap from "../../../../components/LeafletMap";
import { icons } from "../../../../constants/icon";
import DraggableOrderSheet from "../../../../components/DraggableOrderSheet";
import InfoSection from "../../../../components/InfoSection";
import { useLocationSearch, type PickupLocation } from "../../../../utils/useLocationSearch";
import { getCurrentLocation } from "../../../../utils/getCurrentLocation";
import { subscribeOrderUpdates } from "../../../../utils/socket";
import { startBackgroundLocation, stopBackgroundLocation } from "../../../../utils/backgroundLocation";
type ServiceRecord = {
    _id: string;
    name: string;
    price: number;
    vehicleType: "motorbike" | "car";
};

const normalizeVehicleType = (vehicleType: string) => {
    const normalized = vehicleType.trim().toLocaleLowerCase("vi");
    if (normalized === "motorbike" || normalized === "motorcycle" || normalized === "xe máy") {
        return "motorbike";
    }
    if (normalized === "car" || normalized === "ô tô" || normalized === "o to") {
        return "car";
    }
    return normalized;
};

type ActiveOrder = {
    _id: string;
    status:
    | "ACCEPTED"
    | "ARRIVED"
    | "INSPECTING"
    | "AWAITING_PARTS_APPROVAL"
    | "REPAIRING"
    | "COMPLETED"
    | "CANCELLED";
    address: string;
    location: { latitude: number; longitude: number };
    technicianLocation?: {
        latitude: number;
        longitude: number;
        updatedAt?: string;
    } | null;
    estimatedPrice: number;
    totalPrice?: number;
    paymentMethod: "cash" | "momo" | "vnpay";
    partsProposal?: {
        name: string;
        quantity: number;
        unitPrice: number;
        response: "PENDING" | "ACCEPTED" | "REJECTED";
    };
    additionalParts?: { name: string; quantity: number; unitPrice: number }[];
    serviceDetails: {
        category?: string;
        serviceName?: string;
        sparePart?: string;
        vehicleType?: string;
        vehicleMake?: string;
        plate?: string;
        description?: string;
    };
    customerId: {
        fullName: string;
        phone?: string;
    };
};

type QuickActionProps = {
    icon: ImageSourcePropType;
    label: string;
    onPress: () => void;
};

const QuickAction = ({ icon, label, onPress }: QuickActionProps) => (
    <Pressable
        accessibilityRole="button"
        onPress={onPress}
        className="flex-1 items-center justify-center gap-1.5">
        <View className="h-[52px] w-[52px] items-center justify-center rounded-[13px] bg-[#f3f3f3]">
            <Image source={icon} className="h-8 w-8" resizeMode="contain" />
        </View>
        <Text numberOfLines={1} className="text-center text-xs font-bold text-[#111111]">
            {label}
        </Text>
    </Pressable>
);

const MechanicHome = () => {
    const { isLoaded, isSignedIn, user } = useAuth();
    const navigation = useNavigation();
    const { height } = useWindowDimensions();
    const [isAcceptingOrders, setIsAcceptingOrders] = useState(true);
    const {
        pickupLocation,
        pickupAddress,
        isSearchingLocation,
        locationError,
        addressSuggestions,
        handlePickupAddressChange,
        setPickupLocationFromCoordinates,
        searchPickupLocation,
        selectAddressSuggestion,
    } = useLocationSearch();
    const [activeOrder, setActiveOrder] = useState<ActiveOrder | null>(null);
    const [technicianLocation, setTechnicianLocation] = useState<PickupLocation | null>(null);
    const [isOrderSheetExpanded, setIsOrderSheetExpanded] = useState(false);
    const [orderError, setOrderError] = useState("");
    const [trackingError, setTrackingError] = useState("");
    const [partName, setPartName] = useState("");
    const [partQuantity, setPartQuantity] = useState("1");
    const [partUnitPrice, setPartUnitPrice] = useState("");
    const [selectedPartId, setSelectedPartId] = useState("");
    const [openDropdown, setOpenDropdown] = useState(false);
    const [services, setServices] = useState<ServiceRecord[]>([]);
    const [isLoadingServices, setIsLoadingServices] = useState(true);
    const [servicesError, setServicesError] = useState("");
    const [isUpdatingOrder, setIsUpdatingOrder] = useState(false);
    const [locationHeartbeatError, setLocationHeartbeatError] = useState("");
    const lastOpenedAvailableOrderId = useRef<string | null>(null);
    const availableServices = services.filter((service) => {
        if (service.name.trim().toLocaleLowerCase("vi") === "kiểm tra, chẩn đoán tại chỗ") {
            return false;
        }
        const vehicleType = activeOrder?.serviceDetails.vehicleType;
        if (!vehicleType) return true;
        const normalizedVehicleType = normalizeVehicleType(vehicleType);
        return service.vehicleType === normalizedVehicleType;
    });

    useEffect(() => {
        let isCurrent = true;

        const loadServices = async () => {
            setIsLoadingServices(true);
            setServicesError("");
            try {
                const data = await apiRequest<ServiceRecord[]>("/services");
                if (isCurrent) setServices(data);
            } catch (error) {
                if (isCurrent) {
                    setServicesError(
                        error instanceof Error ? error.message : "Không thể tải danh sách dịch vụ.",
                    );
                }
            } finally {
                if (isCurrent) setIsLoadingServices(false);
            }
        };

        void loadServices();
        return () => {
            isCurrent = false;
        };
    }, []);
    const toggleAvailability = async () => {
        const nextValue = !isAcceptingOrders;

        try {
            const result = await apiRequest<{ isAcceptingOrders: boolean }>(
                "/technicians/availability",
                {
                    method: "PUT",
                    body: { isAcceptingOrders: nextValue },
                }
            );

            setIsAcceptingOrders(result.isAcceptingOrders);
            if (!result.isAcceptingOrders) setLocationHeartbeatError("");

            // Bật nhận đơn → gửi vị trí cả khi app chạy nền; tắt → ngừng gửi
            if (result.isAcceptingOrders) {
                const started = await startBackgroundLocation();
                if (!started) {
                    Alert.alert(
                        "Cần quyền vị trí \"Luôn cho phép\"",
                        "Hãy cho phép vị trí ở chế độ Luôn luôn để vẫn nhận đơn khi app chạy nền.",
                    );
                }
            } else {
                await stopBackgroundLocation();
            }

        } catch (error) {
            Alert.alert(
                "Không đổi được trạng thái",
                error instanceof Error ? error.message : "Vui lòng thử lại."
            );
        }
    };
    // Khi bấm nút GPS: tìm địa chỉ gần nhất trước rồi cập nhật nội dung ô nhập.
    const requestCurrentLocation = async () => {
        try {
            const { latitude, longitude } = await getCurrentLocation();
            await setPickupLocationFromCoordinates(latitude, longitude);
            Alert.alert("Đã lấy vị trí", "Vị trí hiện tại đã được hiển thị trên bản đồ.");
        } catch (error) {
            Alert.alert(
                "Không lấy được vị trí",
                error instanceof Error ? error.message : "Vui lòng thử lại.",
            );
        }
    };

    const openOrders = () => {
        router.push("/(tabs)/(MechanicTab)/haveBook");
    };

    const openSettings = () => {
        router.push("/(tabs)/(MechanicTab)/setting");
    };
    const openHistory = () => {
        router.push("/(tabs)/(MechanicTab)/history");
    };

    useEffect(() => {
        let isMounted = true;

        apiRequest<{ isAcceptingOrders: boolean }>("/technicians/availability")
            .then((data) => {
                if (isMounted) {
                    setIsAcceptingOrders(data.isAcceptingOrders);
                    // Đang bật nhận đơn từ lần trước → bật lại gửi vị trí nền
                    if (data.isAcceptingOrders) void startBackgroundLocation();
                }
            })
            .catch((error) => {
                Alert.alert(
                    "Không tải được trạng thái",
                    error instanceof Error ? error.message : "Vui lòng thử lại."
                );
            });

        return () => {
            isMounted = false;
        };
    }, []);

    useEffect(() => {
        if (!isAcceptingOrders) return;

        let isMounted = true;
        let isUpdating = false;
        let heartbeatTimer: ReturnType<typeof setInterval> | undefined;

        const updateLocation = async () => {
            if (!isMounted || isUpdating) return;
            isUpdating = true;

            try {
                const permission = await Location.getForegroundPermissionsAsync();
                if (!isMounted) return;
                if (!permission.granted) {
                    if (isMounted) {
                        setLocationHeartbeatError("Cần cấp quyền vị trí để nhận đơn phù hợp gần bạn.");
                    }
                    return;
                }

                const position = await Location.getCurrentPositionAsync({
                    accuracy: Location.Accuracy.Balanced,
                });
                if (!isMounted) return;
                await apiRequest("/technicians/location", {
                    method: "PUT",
                    body: {
                        latitude: position.coords.latitude,
                        longitude: position.coords.longitude,
                    },
                });
                if (isMounted) setLocationHeartbeatError("");
            } catch (error) {
                if (isMounted) {
                    setLocationHeartbeatError(
                        error instanceof Error ? error.message : "Không cập nhật được vị trí trực tuyến.",
                    );
                }
            } finally {
                isUpdating = false;
            }
        };

        const startHeartbeat = async () => {
            try {
                let permission = await Location.getForegroundPermissionsAsync();
                if (!permission.granted) {
                    permission = await Location.requestForegroundPermissionsAsync();
                }
                if (!permission.granted) {
                    if (isMounted) {
                        setLocationHeartbeatError("Cần cấp quyền vị trí để nhận đơn phù hợp gần bạn.");
                    }
                    return;
                }

                await updateLocation();
                if (!isMounted) return;
                heartbeatTimer = setInterval(() => void updateLocation(), 45_000);
            } catch (error) {
                if (isMounted) {
                    setLocationHeartbeatError(
                        error instanceof Error ? error.message : "Không cập nhật được vị trí trực tuyến.",
                    );
                }
            }
        };

        void startHeartbeat();
        return () => {
            isMounted = false;
            if (heartbeatTimer) clearInterval(heartbeatTimer);
        };
    }, [isAcceptingOrders]);

    useFocusEffect(
        useCallback(() => {
            let isFocused = true;
            let isLoading = false;

            const loadActiveOrder = async () => {
                if (isLoading) return;
                isLoading = true;

                try {
                    const orders = await apiRequest<ActiveOrder[]>("/orders/mine");
                    if (isFocused) {
                        const active = orders.find((order) =>
                            ["ACCEPTED", "ARRIVED", "INSPECTING", "AWAITING_PARTS_APPROVAL", "REPAIRING"].includes(order.status),
                        );
                        if (active) {
                            setActiveOrder(active);
                            setOrderError("");
                            return;
                        }

                        setActiveOrder(null);
                        setTechnicianLocation(null);

                        const availableOrders = await apiRequest<{ _id: string }[]>(
                            "/orders/available",
                        );
                        if (!isFocused) return;

                        const newOrder = availableOrders[0];
                        if (!newOrder) {
                            lastOpenedAvailableOrderId.current = null;
                            setOrderError("");
                            return;
                        }

                        if (newOrder._id !== lastOpenedAvailableOrderId.current) {
                            lastOpenedAvailableOrderId.current = newOrder._id;
                            setOrderError("");
                            router.push({
                                pathname: "/(tabs)/(MechanicTab)/haveBook",
                                params: { orderId: newOrder._id },
                            });
                        }
                    }
                } catch (error) {
                    if (isFocused) {
                        setOrderError(
                            error instanceof Error ? error.message : "Không tải được đơn đang xử lý.",
                        );
                    }
                } finally {
                    isLoading = false;
                }
            };

            void loadActiveOrder();

            // Thời gian thực: có đơn mới mời mình nhận, hoặc đơn đang làm vừa đổi → tải lại ngay
            // Server chỉ gửi sự kiện của đơn liên quan đến tài khoản này nên không cần lọc
            const unsubscribe = subscribeOrderUpdates(() => void loadActiveOrder());

            // Dự phòng khi mất kết nối Socket.IO
            const timer = setInterval(() => void loadActiveOrder(), 15000);
            return () => {
                isFocused = false;
                unsubscribe();
                clearInterval(timer);
            };
        }, []),
    );

    const hasActiveOrder = activeOrder !== null;

    useEffect(() => {
        navigation.setOptions({
            tabBarStyle: { display: hasActiveOrder ? "none" : "flex" },
        });
    }, [hasActiveOrder, navigation]);

    const activeOrderId = activeOrder?._id;

    const activeOrderStatus = activeOrder?.status;
    const activeOrderAddress = activeOrder?.address;

    useEffect(() => {
        if (
            !activeOrderId ||
            !activeOrderAddress ||
            !["ACCEPTED", "ARRIVED", "INSPECTING", "AWAITING_PARTS_APPROVAL", "REPAIRING"].includes(activeOrderStatus ?? "")
        ) return;

        let isCancelled = false;
        let subscription: Location.LocationSubscription | null = null;

        //  Theo dõi liên tục
        const startLocationUpdates = async () => {
            try {
                const permission = await Location.requestForegroundPermissionsAsync();
                if (!permission.granted) {
                    if (!isCancelled) {
                        setTrackingError("Cần cấp quyền vị trí khi dùng ứng dụng để chia sẻ vị trí với khách.");
                    }
                    return;
                }
                if (isCancelled) return;

                const sendCurrentLocation = async (position: Location.LocationObject) => {
                    if (isCancelled) return;

                    const currentLocation = {
                        latitude: position.coords.latitude,
                        longitude: position.coords.longitude,
                        address: activeOrderAddress,
                    };
                    setTechnicianLocation(currentLocation);

                    try {
                        await apiRequest(`/orders/${activeOrderId}/location`, {
                            method: "PUT",
                            body: {
                                latitude: currentLocation.latitude,
                                longitude: currentLocation.longitude,
                            },
                        });
                        if (!isCancelled) setTrackingError("");
                    } catch (error) {
                        if (!isCancelled) {
                            setTrackingError(
                                error instanceof Error
                                    ? error.message
                                    : "Không gửi được vị trí kỹ thuật viên.",
                            );
                        }
                    }
                };

                const locationServicesEnabled = await Location.hasServicesEnabledAsync();
                if (!locationServicesEnabled) {
                    if (!isCancelled) {
                        setTrackingError("Hãy bật dịch vụ định vị trên thiết bị để chia sẻ vị trí.");
                    }
                    return;
                }

                const initialPosition = await Location.getCurrentPositionAsync({
                    accuracy: Location.Accuracy.Balanced,
                });
                await sendCurrentLocation(initialPosition);
                if (isCancelled) return;

                subscription = await Location.watchPositionAsync(
                    {
                        accuracy: Location.Accuracy.High,
                        timeInterval: 3000,
                        distanceInterval: 5,
                    },
                    (position) => void sendCurrentLocation(position),
                );

                if (isCancelled) subscription.remove();
            } catch (error) {
                if (!isCancelled) {
                    setTrackingError(
                        error instanceof Error
                            ? error.message
                            : "Không thể bật theo dõi vị trí kỹ thuật viên.",
                    );
                }
            }
        };

        void startLocationUpdates();
        return () => {
            isCancelled = true;
            subscription?.remove();
        };
    }, [activeOrderId, activeOrderStatus, activeOrderAddress]);

    const markInspecting = async () => {
        if (!activeOrder || isUpdatingOrder) return;

        try {
            setIsUpdatingOrder(true);
            const updated = await apiRequest<ActiveOrder>(
                `/orders/${activeOrder._id}/inspect`,
                { method: "PUT" },
            );
            setActiveOrder(updated);
        } catch (error) {
            Alert.alert(
                "Không cập nhật được trạng thái",
                error instanceof Error ? error.message : "Vui lòng thử lại.",
            );
        } finally {
            setIsUpdatingOrder(false);
        }
    };

    const proposeParts = async () => {
        if (!activeOrder || isUpdatingOrder) return;
        const quantity = Number(partQuantity);
        const unitPrice = Number(partUnitPrice);
        if (!partName.trim() || !partUnitPrice.trim() || !Number.isInteger(quantity) || quantity < 1 ||
            !Number.isFinite(unitPrice) || unitPrice < 0) {
            Alert.alert("Thông tin phụ tùng chưa hợp lệ", "Nhập tên, số lượng và đơn giá hợp lệ.");
            return;
        }

        try {
            setIsUpdatingOrder(true);
            const updated = await apiRequest<ActiveOrder>(
                `/orders/${activeOrder._id}/parts/propose`,
                { method: "PUT", body: { name: partName.trim(), quantity, unitPrice } },
            );
            setActiveOrder(updated);
        } catch (error) {
            Alert.alert(
                "Không gửi được đề xuất",
                error instanceof Error ? error.message : "Vui lòng thử lại.",
            );
        } finally {
            setIsUpdatingOrder(false);
        }
    };

    const startRepair = async () => {
        if (!activeOrder || isUpdatingOrder) return;
        try {
            setIsUpdatingOrder(true);
            const updated = await apiRequest<ActiveOrder>(
                `/orders/${activeOrder._id}/repair`,
                { method: "PUT" },
            );
            setActiveOrder(updated);
        } catch (error) {
            Alert.alert(
                "Không bắt đầu sửa chữa được",
                error instanceof Error ? error.message : "Vui lòng thử lại.",
            );
        } finally {
            setIsUpdatingOrder(false);
        }
    };

    const completeOrder = async () => {
        if (!activeOrder || isUpdatingOrder) return;

        try {
            setIsUpdatingOrder(true);
            const completed = await apiRequest<ActiveOrder>(
                `/orders/${activeOrder._id}/complete`,
                { method: "PUT" },
            );
            setActiveOrder(null);
            setTechnicianLocation(null);
            setIsOrderSheetExpanded(false);
            router.push({
                pathname: "/(tabs)/(MechanicTab)/bill",
                params: { orderId: completed._id },
            });
        } catch (error) {
            Alert.alert(
                "Không hoàn thành được đơn",
                error instanceof Error ? error.message : "Vui lòng thử lại.",
            );
        } finally {
            setIsUpdatingOrder(false);
        }
    };

    if (!isLoaded) {
        return null;
    }

    if (!isSignedIn || !user) {
        return <Redirect href="/(auth)/welcome" />;
    }

    if (user.role !== "technician") {
        return <Redirect href="/(tabs)/(CustomerTab)/home" />;
    }

    if (activeOrder) {
        const details = activeOrder.serviceDetails;
        const additionalPartsCost = activeOrder.additionalParts?.reduce(
            (total, part) => total + part.quantity * part.unitPrice,
            0,
        ) ?? 0;
        const currentTotalPrice = activeOrder.totalPrice ?? activeOrder.estimatedPrice;
        const mechanicStatusText = {
            ACCEPTED: "Đã xác nhận đơn",
            ARRIVED: "Đã đến vị trí khách",
            INSPECTING: "Đang kiểm tra",
            AWAITING_PARTS_APPROVAL: "Chờ khách xác nhận phụ tùng",
            REPAIRING: "Đang sửa chữa",
            COMPLETED: "Hoàn thành",
            CANCELLED: "Đã hủy",
        }[activeOrder.status];
        return (
            <View className="flex-1 bg-[#e8e5dc]">
                <View className="absolute inset-0">
                    <LeafletMap
                        location={{ ...activeOrder.location, address: activeOrder.address }}
                        technicianLocation={
                            technicianLocation ??
                            (activeOrder.technicianLocation &&
                                Number.isFinite(activeOrder.technicianLocation.latitude) &&
                                Number.isFinite(activeOrder.technicianLocation.longitude)
                                ? activeOrder.technicianLocation
                                : null)
                        }
                        pickupLabel="Vị trí khách hàng"
                    />
                </View>
                <DraggableOrderSheet
                    expanded={isOrderSheetExpanded}
                    onExpandedChange={setIsOrderSheetExpanded}
                    screenHeight={height}
                    swipeEnabled
                    compactContent={
                        <View className="px-[22px] pb-2.5">
                            <Text className="text-[15px] font-semibold text-[#858585]">Khách hàng</Text>
                            <Text className="mt-0.5 text-[22px] font-bold text-[#111111]">
                                {activeOrder.customerId?.fullName ?? "Khách hàng"}
                            </Text>
                            <Text className="mt-1 text-[15px] font-semibold text-[#555555]">
                                Biển số: {details.plate || "Chưa cung cấp"}
                            </Text>
                        </View>
                    }>
                    {orderError ? (
                        <Text accessibilityRole="alert" className="mb-3 text-sm text-[#b42318]">{orderError}</Text>
                    ) : null}

                    {trackingError ? (
                        <Text accessibilityRole="alert" className="mb-3 text-sm text-[#b42318]">{trackingError}</Text>
                    ) : null}

                    <InfoSection
                        title="Thông tin khách hàng"
                        icon={icons.person}
                        rows={[
                            { label: "Tên khách hàng", value: activeOrder.customerId?.fullName ?? "Khách hàng" },
                            { label: "Số điện thoại", value: activeOrder.customerId?.phone ?? "Chưa cung cấp" },
                        ]} />

                    <View className="mx-[-22px] mb-3 h-[7px] bg-[#e7e7e7]" />

                    {activeOrder.customerId ? (
                        <View className="mb-3">
                            <View className="mt-3 flex-row justify-center gap-12">
                                <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel="Gọi kỹ thuật viên"
                                    onPress={() => {
                                        if (activeOrder.customerId?.phone) {
                                            void Linking.openURL(`tel:${activeOrder.customerId.phone}`);
                                        }
                                    }}
                                    disabled={!activeOrder.customerId.phone}
                                    className="items-center"
                                >
                                    <View className="h-12 w-12 items-center justify-center rounded-full bg-[#eeeeee]">
                                        <Image source={icons.call} className="h-7 w-7" resizeMode="contain" />
                                    </View>
                                    <Text className="mt-1 text-[16px] font-bold text-[#111111]">Gọi khách hàng</Text>
                                </Pressable>
                                <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel="Nhắn tin cho khách hàng"
                                    onPress={() => {
                                        if (activeOrder.customerId?.phone) {
                                            void Linking.openURL(`sms:${activeOrder.customerId.phone}`);
                                        }
                                    }}
                                    disabled={!activeOrder.customerId.phone}
                                    className="items-center">
                                    <View className="h-12 w-12 items-center justify-center rounded-full bg-[#eeeeee]">
                                        <Image source={icons.message} className="h-7 w-7" />
                                    </View>
                                    <Text className="mt-1 text-[16px] font-bold text-[#111111]">Nhắn tin</Text>
                                </Pressable>
                            </View>
                            <View className="mx-[-22px] mt-3 h-[7px] bg-[#e7e7e7]" />
                        </View>
                    ) : null}

                    <InfoSection title="Địa điểm" icon={icons.location} rows={[{ label: "Địa chỉ", value: activeOrder.address }]} />
                    <View className="mx-[-22px] mb-3 h-[7px] bg-[#e7e7e7]" />
                    <InfoSection
                        title="Thông tin yêu cầu"
                        icon={icons.info}
                        rows={[
                            { label: "Loại xe", value: details.vehicleType || "Chưa cung cấp" },
                            { label: "Hãng xe", value: details.vehicleMake || "Chưa cung cấp" },
                            { label: "Biển số", value: details.plate || "Chưa cung cấp" },
                            { label: "Dịch vụ", value: details.serviceName || details.category || "Chưa cung cấp" },
                            { label: "Phụ tùng", value: details.sparePart || "Không có" },
                            { label: "Mô tả", value: details.description || "Không có" },
                        ]} />
                    <View className="mx-[-22px] mt-3 h-[7px] bg-[#e7e7e7]" />
                    <View>
                        <InfoSection
                            title="Thanh toán"
                            rows={[
                                {
                                    label: "Phương thức",
                                    value: activeOrder.paymentMethod === "cash"
                                        ? "Tiền mặt"
                                        : activeOrder.paymentMethod === "momo"
                                            ? "MoMo"
                                            : activeOrder.paymentMethod === "vnpay"
                                                ? "VNPay"
                                                : activeOrder.paymentMethod,
                                },
                                {
                                    label: "Giá ước tính",
                                    value: `${activeOrder.estimatedPrice.toLocaleString("vi-VN")}đ`,
                                },
                            ]}
                        />
                        {activeOrder.additionalParts?.length ? (
                            <View className="rounded-xl">
                                <Text className="mb-2 text-base font-bold text-[#111111]">Chi phí phát sinh</Text>
                                {activeOrder.additionalParts.map((part, index) => (
                                    <View
                                        key={`${part.name}-${index}`}
                                        className="flex-row items-center justify-between border-b border-[#e1e6eb] py-2"
                                    >
                                        <View className="flex-1 pr-3">
                                            <Text className="text-[15px] font-semibold text-[#111111]">{part.name}</Text>
                                            <Text className="mt-0.5 text-[13px] text-[#666666]">
                                                {part.quantity} x {part.unitPrice.toLocaleString("vi-VN")}đ
                                            </Text>
                                        </View>
                                        <Text className="text-[15px] font-bold text-[#24527a]">
                                            {(part.quantity * part.unitPrice).toLocaleString("vi-VN")}đ
                                        </Text>
                                    </View>
                                ))}
                            </View>
                        ) : null}
                        <View className="mt-2 flex-row items-center justify-between pt-2">
                            <Text className="text-[15px] font-bold text-[#111111]">Tổng tiền</Text>
                            <Text className="text-base font-bold text-[#16835d]">
                                {currentTotalPrice.toLocaleString("vi-VN")}đ
                            </Text>
                        </View>
                    </View>
                    <Text className="mb-2 text-base font-bold text-[#16835d]">{mechanicStatusText}</Text>
                    {activeOrder.status === "ACCEPTED" ? (
                        <Pressable
                            accessibilityRole="button"
                            disabled={isUpdatingOrder}
                            onPress={() => void markInspecting()}
                            className="mt-2 items-center justify-center rounded-xl bg-[#80b5f8] py-4"
                        >
                            <Text className="text-base font-bold text-[#111111]">Bắt đầu kiểm tra</Text>
                        </Pressable>
                    ) : null}
                    {activeOrder.status === "INSPECTING" ? (
                        <View className="mt-3 rounded-xl bg-[#f4f7fb] p-3.5">
                            <Text className="mb-2 text-base font-bold text-[#111111]">Chi phí phát sinh</Text>
                            <Text className="mb-2.5 text-[14px] text-[#555555]">Chọn phụ tùng cần thay</Text>
                            <View className="mb-2.5 flex-row items-start gap-2">
                                {isLoadingServices ? (
                                    <ActivityIndicator className="flex-1" color="#16835d" />
                                ) : servicesError ? (
                                    <Text accessibilityRole="alert" className="flex-1 text-[14px] text-[#b42318]">
                                        {servicesError}
                                    </Text>
                                ) : availableServices.length === 0 ? (
                                    <Text className="flex-1 text-[14px] text-[#555555]">
                                        Chưa có dịch vụ phù hợp với loại xe này.
                                    </Text>
                                ) : (
                                    <View className="flex-1">
                                        <TouchableOpacity
                                            accessibilityRole="button"
                                            accessibilityLabel="Phụ tùng cần thay"
                                            onPress={() => setOpenDropdown((isOpen) => !isOpen)}
                                            className="min-h-[46px] flex-row items-center justify-between rounded-lg border border-[#d0d5dd] bg-white px-3"
                                        >
                                            <Text
                                                numberOfLines={1}
                                                className={`flex-1 text-[15px] ${selectedPartId ? "text-[#111111]" : "text-[#929292]"}`}
                                            >
                                                {availableServices.find((service) => service._id === selectedPartId)?.name || "Chọn phụ tùng"}
                                            </Text>
                                            <Text className="ml-2 text-[20px] text-black">{openDropdown ? "⌃" : "⌄"}</Text>
                                        </TouchableOpacity>
                                        {openDropdown ? (
                                            <View className="mt-1 rounded-lg border border-[#d0d5dd] bg-white">
                                                {availableServices.map((service) => (
                                                    <TouchableOpacity
                                                        key={service._id}
                                                        accessibilityRole="button"
                                                        onPress={() => {
                                                            setSelectedPartId(service._id);
                                                            setPartName(service.name);
                                                            setPartUnitPrice(String(service.price));
                                                            setOpenDropdown(false);
                                                        }}
                                                        className="border-b border-[#edf0f2] px-3 py-3 last:border-b-0"
                                                    >
                                                        <Text className="text-[15px] text-[#111111]">
                                                            {service.name} — {service.price.toLocaleString("vi-VN")}đ
                                                        </Text>
                                                    </TouchableOpacity>
                                                ))}
                                            </View>
                                        ) : null}
                                    </View>
                                )}
                                <TextInput
                                    accessibilityLabel="Số lượng phụ tùng"
                                    value={partQuantity}
                                    onChangeText={setPartQuantity}
                                    keyboardType="number-pad"
                                    placeholder="Số lượng"
                                    className="min-h-[46px] w-[72px] rounded-lg border border-[#d0d5dd] bg-white px-3 text-center text-[#111111]" />
                            </View>
                            <Pressable
                                accessibilityRole="button"
                                disabled={isUpdatingOrder}
                                onPress={() => void proposeParts()}
                                className="min-h-[46px] items-center justify-center rounded-[10px] border border-[#80b5f8] bg-white px-3">
                                <Text className="text-[15px] font-bold text-[#24527a]">Gửi đề xuất phụ tùng</Text>
                            </Pressable>
                            <Pressable
                                accessibilityRole="button"
                                disabled={isUpdatingOrder}
                                onPress={() => void startRepair()}
                                className="mt-2 items-center justify-center rounded-xl bg-[#80b5f8] py-4">
                                <Text className="text-base font-bold text-[#111111]">Tiến hành sửa chữa</Text>
                            </Pressable>
                        </View>
                    ) : null}
                    {activeOrder.status === "AWAITING_PARTS_APPROVAL" ? (
                        <View className="mt-3 rounded-xl bg-[#f4f7fb] p-3.5">
                            <Text className="mb-2 text-base font-bold text-[#111111]">Đang chờ khách xác nhận phụ tùng</Text>
                            {activeOrder.partsProposal ? (
                                <Text className="mb-3 text-[15px] text-[#555555]">
                                    {activeOrder.partsProposal.name} x {activeOrder.partsProposal.quantity} —{" "}
                                    {(activeOrder.partsProposal.unitPrice * activeOrder.partsProposal.quantity).toLocaleString("vi-VN")}đ
                                </Text>
                            ) : null}
                        </View>
                    ) : null}
                    {activeOrder.status === "REPAIRING" || activeOrder.status === "ARRIVED" ? (
                        <Pressable
                            accessibilityRole="button"
                            disabled={isUpdatingOrder}
                            onPress={() => void completeOrder()}
                            className="mt-2 items-center justify-center rounded-xl bg-[#80b5f8] py-4"
                        >
                            <Text className="text-base font-bold text-[#111111]">Hoàn thành đơn</Text>
                        </Pressable>
                    ) : null}
                </DraggableOrderSheet>
            </View>
        );
    }

    return (
        <View className="flex-1 bg-[#e8e5dc]">
            <View className="absolute inset-0">
                <LeafletMap location={pickupLocation} />
            </View>

            <View className="absolute top-0 left-0 right-0 z-10 flex-col gap-2 p-4 pt-12">
                <View className="flex-row items-center gap-2">
                    {/* Ô nhập địa chỉ (TextInput) */}
                    <View className="h-[52px] flex-1 flex-row items-center rounded-[14px] bg-white px-3 shadow-md">
                        <Image
                            source={icons.location}
                            resizeMode="contain"
                            className="mr-2 h-6 w-6" />
                        <View className="flex-1 flex-row items-center">
                            <TextInput
                                accessibilityLabel="Địa chỉ điểm của kỹ thuật viên"
                                editable={!isSearchingLocation}
                                onChangeText={handlePickupAddressChange}
                                onSubmitEditing={() => void searchPickupLocation()}
                                placeholder="Nhập vị trí cần tìm"
                                placeholderTextColor="#858585"
                                returnKeyType="search"
                                value={pickupAddress}
                                className="flex-1 p-0 text-sm font-semibold text-[#333333]" />
                            {/* Nút xóa nhanh nội dung địa chỉ, đặt ngay cạnh ô nhập. */}
                            {pickupAddress.length > 0 && !isSearchingLocation ? (
                                <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel="Xóa địa chỉ"
                                    onPress={() => handlePickupAddressChange("")}
                                    className="ml-2 h-8 w-8 items-center justify-center rounded-full bg-[#f2f2f2]">
                                    <Text className="text-lg text-[#666666]">x</Text>
                                </Pressable>
                            ) : null}
                        </View>
                    </View>

                    {/* Nút Tìm */}
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Tìm địa chỉ trên bản đồ"
                        disabled={isSearchingLocation}
                        onPress={() => void searchPickupLocation()}
                        className="h-[52px] min-w-[52px] items-center justify-center rounded-[14px] bg-[#e8f5ef] shadow-md">
                        {isSearchingLocation ? (
                            <ActivityIndicator color="#4fa185" />
                        ) : (
                            <Text className="text-sm font-bold text-[#16835d]">Tìm</Text>
                        )}
                    </Pressable>
                </View>

                {/* Danh sách gợi ý địa chỉ kiểu Google Maps dùng dữ liệu OpenStreetMap/Nominatim. */}
                {addressSuggestions.length > 0 ? (
                    <View className="overflow-hidden rounded-[12px] bg-white shadow-md">
                        {addressSuggestions.map((suggestion) => (
                            <Pressable
                                key={suggestion.placeId}
                                accessibilityRole="button"
                                accessibilityLabel={`Chọn địa chỉ ${suggestion.displayName}`}
                                onPress={() => selectAddressSuggestion(suggestion)}
                                className="border-b border-[#eeeeee] px-3 py-2.5"
                            >
                                <Text numberOfLines={2} className="text-[13px] text-[#333333]">
                                    {suggestion.displayName}
                                </Text>
                            </Pressable>
                        ))}
                    </View>
                ) : null}

                {locationError ? (
                    <Text accessibilityRole="alert" className="rounded-[10px] bg-white px-3 py-2 text-[13px] text-[#b42318] shadow-md">
                        {locationError}
                    </Text>
                ) : null}
            </View>

            {/* Tabsbar của home */}
            <View className="absolute bottom-0 left-0 right-0 p-4 pb-8">
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Định vị vị trí hiện tại bằng GPS"
                    onPress={() => void requestCurrentLocation()}
                    className="absolute -top-14 right-4 h-12 w-12 items-center justify-center rounded-full bg-white shadow-md z-10">
                    <Image
                        source={icons.targetLocation}
                        className="h-7 w-7"
                        resizeMode="contain"
                    />
                </Pressable>

                {/* Các thông báo lỗi (nếu có) */}
                {orderError ? (
                    <Text accessibilityRole="alert" className="mb-3 text-sm text-[#b42318]">
                        {orderError}
                    </Text>
                ) : null}
                {locationHeartbeatError ? (
                    <Text accessibilityRole="alert" className="mb-3 text-sm text-[#b42318]">
                        {locationHeartbeatError}
                    </Text>
                ) : null}

                {/* Nút Bật/Tắt nhận đơn chính */}
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                        isAcceptingOrders ? "Tắt nhận đơn" : "Bật nhận đơn"
                    }
                    onPress={() => void toggleAvailability()}
                    className="mb-3 min-h-[58px] flex-row items-center justify-between rounded-[14px] bg-white px-[18px] shadow-md">
                    <View className="flex-row items-center">
                        <View
                            className={`mr-3 h-[13px] w-[13px] rounded-full ${isAcceptingOrders ? "bg-[#00d94b]" : "bg-[#ff2020]"
                                }`}
                        />
                        <Text className="text-base font-bold text-[#111111]">
                            {isAcceptingOrders
                                ? "Đang bật nhận đơn"
                                : "Đang tắt nhận đơn"}
                        </Text>
                    </View>
                </Pressable>

                {/* Các nút QuickAction ở dưới */}
                <View className="min-h-[116px] flex-row items-center justify-around rounded-[18px] bg-white px-1.5 py-3 shadow-lg">
                    <QuickAction
                        icon={icons.power}
                        label={isAcceptingOrders ? "Tắt nhận đơn" : "Bật nhận đơn"}
                        onPress={() => void toggleAvailability()} />

                    <QuickAction icon={icons.book} label="Đơn đặt" onPress={openOrders} />

                    <QuickAction icon={icons.history} label="Lịch sử" onPress={openHistory} />

                    <QuickAction icon={icons.setting} label="Cài đặt" onPress={openSettings} />
                </View>
            </View>
        </View>
    );
};

export default MechanicHome;