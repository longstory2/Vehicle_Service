// Khách: chọn vị trí, chọn kỹ thuật viên, theo dõi đơn
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, TextInput, View, Image, useWindowDimensions } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { serviceCategories, serviceEstimatedPrices, spareParts, vehicleMakes, vehicleTypes, } from "../../../../constants/data";
import LeafletMap from "../../../../components/LeafletMap";
import { icons } from "../../../../constants/icon";
import DraggableOrderSheet from "../../../../components/DraggableOrderSheet";
import BackButton from "../../../../components/BackButton";
import { useBooking } from "../../../../utils/useBooking";
import technicianAvatar from "../../../../assets/images/avatar.png";
import InfoSection from "../../../../components/InfoSection";
import PaymentSummary from "../../../../components/PaymentSummary";
import TechnicianSelectionModal from "../../../../components/TechnicianSelectionModal";

// Tham số nhận từ màn hình trước qua Expo Router
type BookingParams = {
    orderId?: string | string[];
    categoryId?: string | string[];
    vehicleTypeId?: string | string[];
    vehicleMakeId?: string | string[];
    plate?: string | string[];
    serviceName?: string | string[];
    sparePartId?: string | string[];
    mileage?: string | string[];
    description?: string | string[];
    estimatedPrice?: string | string[];
    paymentMethod?: string | string[];
};

// Tham số có thể là mảng → chỉ lấy giá trị đầu tiên
const readParam = (value?: string | string[]) =>
    Array.isArray(value) ? value[0] ?? "" : value ?? "";

// Ước lượng thời gian kỹ thuật viên đến vị trí khách
// (khoảng cách đường chim bay theo công thức Haversine, tốc độ 30 km/h, tối thiểu 5 phút)
const estimateArrivalMinutes = (
    from?: { latitude: number; longitude: number } | null,
    to?: { latitude: number; longitude: number } | null,
    fallbackDistanceKm?: number,
) => {
    let distanceKm = Number.isFinite(fallbackDistanceKm) ? Number(fallbackDistanceKm) : 0;

    if (from && to) {
        const earthRadiusKm = 6371;
        const toRadians = (degrees: number) => degrees * Math.PI / 180;
        const latitudeDelta = toRadians(to.latitude - from.latitude);
        const longitudeDelta = toRadians(to.longitude - from.longitude);
        const latitude1 = toRadians(from.latitude);
        const latitude2 = toRadians(to.latitude);
        const haversine =
            Math.sin(latitudeDelta / 2) * Math.sin(latitudeDelta / 2)
            + Math.cos(latitude1) * Math.cos(latitude2)
            * Math.sin(longitudeDelta / 2) * Math.sin(longitudeDelta / 2);
        distanceKm = 2 * earthRadiusKm * Math.asin(Math.sqrt(haversine));
    }

    if (!Number.isFinite(distanceKm) || distanceKm <= 0) return null;
    return Math.max(5, Math.ceil(distanceKm / 30 * 60));
};

const BookScreen = () => {
    // ===== 1. Đọc dữ liệu đặt lịch từ tham số =====
    const params = useLocalSearchParams<BookingParams>();
    const orderId = readParam(params.orderId);
    const categoryId = readParam(params.categoryId);
    const vehicleTypeId = readParam(params.vehicleTypeId);
    const vehicleMakeId = readParam(params.vehicleMakeId);
    const plate = readParam(params.plate);
    const serviceName = readParam(params.serviceName);
    const sparePartId = readParam(params.sparePartId);
    const mileage = readParam(params.mileage);
    const description = readParam(params.description);
    const routePrice = readParam(params.estimatedPrice);
    const routePaymentMethod = readParam(params.paymentMethod);
    // Mặc định là tiền mặt
    const paymentMethod = routePaymentMethod === "vnpay" ? "vnpay" : "cash";
    const selectedCategory = serviceCategories.find((item) => item.id === categoryId);
    const selectedSparePart = spareParts.find((item) => item.id === sparePartId);
    const selectedPrice = Number(routePrice);
    // Thứ tự ưu tiên giá: tham số → giá phụ tùng → giá theo loại dịch vụ → 0
    const estimatedPrice = routePrice !== "" && Number.isFinite(selectedPrice)
        ? selectedPrice
        : selectedSparePart?.estimatedPrice
        ?? serviceEstimatedPrices[categoryId]
        ?? 0;

    // ===== 2. Trạng thái và hành động của đơn =====
    const {
        activeOrder,
        isSubmitting,
        technicianCandidates,
        selectedTechnicianId,
        setSelectedTechnicianId,
        isCandidateModalVisible,
        closeCandidateModal,
        selectTechnician,
        isSheetExpanded,
        setIsSheetExpanded,
        trackingError,
        isUpdatingOrder,
        pickupAddress,
        pickupLocation,
        locationError,
        isSearchingLocation,
        addressSuggestions,
        handlePickupAddressChange,
        setPickupLocationFromMapCoordinates,
        searchPickupLocation,
        selectAddressSuggestion,
        requestCurrentLocation,
        submitBooking,
        cancelOrder,
        respondToParts,
    } = useBooking({
        orderId,
        categoryId,
        vehicleTypeId,
        vehicleMakeId,
        plate,
        serviceName,
        sparePartId,
        mileage,
        description,
        estimatedPrice,
        paymentMethod,
    });

    // ===== 3. Dữ liệu hiển thị khi đang đặt lịch =====
    const serviceRows = [
        { label: "Loại dịch vụ", value: selectedCategory?.title ?? "Chưa có loại dịch vụ" },
        ...(serviceName ? [{ label: "Dịch vụ cần thực hiện", value: serviceName }] : []),
        ...(selectedSparePart ? [{ label: "Phụ tùng", value: selectedSparePart.label }] : []),
        ...(mileage ? [{ label: "Số Km hiện tại", value: `${mileage} km` }] : []),
        { label: "Mô tả", value: description || "Chưa có mô tả" },
    ];

    const { height } = useWindowDimensions();
    // Giữ bản đồ ở mức vừa đủ để phần nhập địa chỉ có thêm không gian cuộn
    // cho toàn bộ thông tin xe và mô tả dịch vụ.
    const mapHeight = height * 0.52;

    const vehicleRows = [
        {
            label: "Loại xe",
            value: vehicleTypes.find((item) => item.id === vehicleTypeId)?.label ?? "Chưa có loại xe",
        },
        {
            label: "Hãng xe",
            value: vehicleMakes.find((item) => item.id === vehicleMakeId)?.label ?? "Chưa có hãng xe",
        },
        {
            label: "Biển số xe",
            value: plate || "Chưa có biển số",
        },
    ];

    // ===== CHẾ ĐỘ B: THEO DÕI ĐƠN =====
    if (activeOrder) {
        // Lời mời đang chờ, nếu không có thì lấy lời mời gần nhất
        const pendingOffer = activeOrder.offers?.find((offer) => offer.response === "PENDING");
        const selectedOffer = pendingOffer ?? activeOrder.offers?.at(-1);
        const needsTechnicianReselection =
            selectedOffer?.response === "REJECTED" || selectedOffer?.response === "EXPIRED";
        const offeredTechnician =
            selectedOffer && typeof selectedOffer.technicianId === "object"
                ? selectedOffer.technicianId
                : null;
        // // Chỉ tính thời gian đến khi đơn đang PENDING hoặc ACCEPTED
        // const fallbackDistanceKm = activeOrder.candidateTechnicians?.[0]?.distanceKm;
        // const arrivalMinutes = ["PENDING", "ACCEPTED"]
        //     .includes(activeOrder.status)
        //     ? estimateArrivalMinutes(activeOrder.technicianLocation, activeOrder.location, fallbackDistanceKm)
        //     : null;
        // Câu trạng thái tiếng Việt theo trạng thái đơn
        const orderStatusText = {
            PENDING: selectedOffer?.response === "REJECTED"
                ? "Kỹ thuật viên đã từ chối đơn"
                : selectedOffer?.response === "EXPIRED"
                    ? "Kỹ thuật viên đã hết thời gian xác nhận"
                    : offeredTechnician?.fullName
                        ? `Đang chờ ${offeredTechnician.fullName} xác nhận`
                        : "Đang chờ kỹ thuật viên xác nhận",
            ACCEPTED: "Kỹ thuật viên",
            ARRIVED: "Kỹ thuật viên đã đến vị trí của bạn",
            INSPECTING: "Đang kiểm tra",
            AWAITING_PARTS_APPROVAL: "Chờ bạn xác nhận phụ tùng",
            REPAIRING: "Đang sửa chữa",
            COMPLETED: "Đơn đã hoàn thành",
            CANCELLED: "Đơn đã hủy",
        }[activeOrder.status];

        const orderVehicleRows = [
            { label: "Loại xe", value: activeOrder.serviceDetails.vehicleType || "Chưa có" },
            { label: "Hãng xe", value: activeOrder.serviceDetails.vehicleMake || "Chưa có" },
            { label: "Biển số xe", value: activeOrder.serviceDetails.plate || "Chưa có" },
        ];

        const orderServiceRows = [
            { label: "Loại dịch vụ", value: activeOrder.serviceDetails.category || "Chưa có" },
            ...(activeOrder.serviceDetails.serviceName
                ? [{ label: "Dịch vụ", value: activeOrder.serviceDetails.serviceName }]
                : []),
            ...(activeOrder.serviceDetails.sparePart
                ? [{ label: "Phụ tùng", value: activeOrder.serviceDetails.sparePart }]
                : []),
            { label: "Mô tả", value: activeOrder.serviceDetails.description || "Không có" },
        ];

        return (
            <View className="flex-1 bg-[#eeeeee]">
                {/* Bản đồ nền: điểm sửa xe và vị trí kỹ thuật viên */}
                <View className="absolute inset-0">
                    <LeafletMap
                        location={{ ...activeOrder.location, address: activeOrder.address }}
                        technicianLocation={
                            activeOrder.technicianLocation &&
                                Number.isFinite(activeOrder.technicianLocation.latitude) &&
                                Number.isFinite(activeOrder.technicianLocation.longitude)
                                ? activeOrder.technicianLocation
                                : null
                        }
                        pickupLabel="Điểm sửa xe" />
                </View>

                {/* Thanh trên cùng: quay lại lịch sử đơn */}
                <View pointerEvents="box-none" className="absolute top-0 left-0 right-0 z-10 flex-row items-center gap-2 p-4 pt-12">
                    <BackButton
                        accessibilityLabel="Quay lại lịch sử đơn"
                        onPress={() => router.replace("/(tabs)/(CustomerTab)/history")} />
                    <Text className="rounded-[18px] bg-white px-3.5 py-2.5 text-base font-jakarta-bold text-[#111111] shadow-md">
                        Đơn của bạn
                    </Text>
                </View>

                <DraggableOrderSheet
                    expanded={isSheetExpanded}
                    onExpandedChange={setIsSheetExpanded}
                    screenHeight={height}
                    swipeEnabled
                    compactContent={
                        // Phần luôn hiển thị: trạng thái, thời gian đến, kỹ thuật viên
                        <View className="px-[22px] pb-3">
                            <View className="flex-row items-start justify-between">
                                <View className="flex-1 pr-3">
                                    <Text className="text-[21px] font-jakarta-bold text-[#111111]">{orderStatusText}</Text>
                                </View>
                            </View>
                            {/* {arrivalMinutes !== null ? (
                                <Text className="mt-2 text-[14px] font-jakarta-semibold text-[#16835d]">
                                    Dự kiến đến trong vòng {arrivalMinutes} phút
                                </Text>
                            ) : null} */}
                            {activeOrder.additionalParts?.length ? (
                                <Text numberOfLines={1} className="mt-2 text-sm text-[#555555] font-jakarta">
                                    Phụ tùng phát sinh: {activeOrder.additionalParts.map((part) => part.name).join(", ")}
                                </Text>
                            ) : null}
                            {activeOrder.technicianId ? (
                                <View className="mt-3 flex-row items-center">
                                    <Image source={icons.techAvatar} className="h-12 w-12 rounded-full" />
                                    <Text className="ml-3 text-[17px] font-jakarta-bold text-[#111111]">
                                        {activeOrder.technicianId.fullName}
                                    </Text>
                                </View>
                            ) : offeredTechnician ? (
                                <View className="mt-3 flex-row items-center">
                                    <Image source={technicianAvatar} className="h-12 w-12 rounded-full" />
                                    <Text className="ml-3 text-[15px] text-[#555555] font-jakarta">
                                        {selectedOffer?.response === "REJECTED"
                                            ? `${offeredTechnician.fullName} đã từ chối đơn`
                                            : selectedOffer?.response === "EXPIRED"
                                                ? `${offeredTechnician.fullName} đã hết thời gian xác nhận`
                                                : `Đang chờ ${offeredTechnician.fullName} xác nhận`}
                                    </Text>
                                </View>
                            ) : (
                                <Text className="mt-1.5 text-[13px] text-[#777777] font-jakarta">
                                    Đơn đang chờ kỹ thuật viên xác nhận.
                                </Text>
                            )}
                        </View>
                    }>
                    {/* Gọi điện / nhắn tin khi đã có kỹ thuật viên */}
                    {activeOrder.technicianId ? (
                        <View className="mb-3">

                            <View className="mx-[-22px] mb-3 h-[7px] bg-[#e7e7e7]" />

                            <View className="mt-3 flex-row justify-center gap-12">
                                <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel="Gọi kỹ thuật viên"
                                    onPress={() => {
                                        if (activeOrder.technicianId?.phone) {
                                            void Linking.openURL(`tel:${activeOrder.technicianId.phone}`);
                                        }
                                    }}
                                    disabled={!activeOrder.technicianId.phone}
                                    className="items-center">
                                    <View className="h-12 w-12 items-center justify-center rounded-full bg-[#eeeeee]">
                                        <Image source={icons.call} className="h-7 w-7" resizeMode="contain" />
                                    </View>
                                    <Text className="mt-1 text-[16px] font-jakarta-bold text-[#111111]">Gọi KTV</Text>
                                </Pressable>
                                <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel="Nhắn tin cho kỹ thuật viên"
                                    onPress={() => {
                                        if (activeOrder.technicianId?.phone) {
                                            void Linking.openURL(`sms:${activeOrder.technicianId.phone}`);
                                        }
                                    }}
                                    disabled={!activeOrder.technicianId.phone}
                                    className="items-center">
                                    <View className="h-12 w-12 items-center justify-center rounded-full bg-[#eeeeee]">
                                        <Image source={icons.message} className="h-7 w-7" resizeMode="contain" />
                                    </View>
                                    <Text className="mt-1 text-[16px] font-jakarta-bold text-[#111111]">Nhắn tin</Text>
                                </Pressable>
                            </View>
                            <View className="mx-[-22px] mt-3 h-[7px] bg-[#e7e7e7]" />
                        </View>
                    ) : null}
                    {trackingError ? (
                        <Text accessibilityRole="alert" className="mb-3 text-sm text-[#b42318] font-jakarta">
                            {trackingError}
                        </Text>
                    ) : null}
                    {/* Chi tiết đơn: địa điểm, xe, dịch vụ */}
                    <InfoSection title="Địa điểm" icon={icons.location} rows={[{ label: "Địa chỉ", value: activeOrder.address }]} />

                    <View className="mx-[-22px] mb-3 h-[7px] bg-[#e7e7e7]" />
                    <InfoSection title="Thông tin xe của bạn" icon={icons.profile} rows={orderVehicleRows} />

                    <View className="mx-[-22px] mb-3 h-[7px] bg-[#e7e7e7]" />
                    <InfoSection title="Thông tin dịch vụ yêu cầu" icon={icons.info} rows={orderServiceRows} />

                    <View className="mx-[-22px] mb-3 h-[7px] bg-[#e7e7e7]" />

                    {/* Thanh toán: phương thức, giá ước tính, chi phí phát sinh, tổng tiền */}
                    <PaymentSummary order={activeOrder} />
                    {/* Kỹ thuật viên đề xuất phụ tùng → khách đồng ý / từ chối */}
                    {activeOrder.status === "AWAITING_PARTS_APPROVAL" && activeOrder.partsProposal ? (
                        <View className="mt-3 p-3.5 rounded-xl bg-[#f4f7fb]">
                            <Text className="text-base font-jakarta-bold text-[#111111]">Kỹ thuật viên đề xuất phụ tùng</Text>
                            <Text className="mt-1.5 mb-3 text-[15px] text-[#555555] font-jakarta">
                                {activeOrder.partsProposal.name} x {activeOrder.partsProposal.quantity} —{" "}
                                {(activeOrder.partsProposal.unitPrice * activeOrder.partsProposal.quantity).toLocaleString("vi-VN")}đ
                            </Text>
                            <View className="flex-row gap-2.5">
                                <Pressable
                                    accessibilityRole="button"
                                    disabled={isUpdatingOrder}
                                    onPress={() => void respondToParts(false)}
                                    className="min-h-[48px] flex-1 items-center justify-center mt-3 rounded-[10px] px-3 border border-[#b42318] bg-white">
                                    <Text className="text-[15px] font-jakarta-bold text-[#b42318]">Từ chối</Text>
                                </Pressable>
                                <Pressable
                                    accessibilityRole="button"
                                    disabled={isUpdatingOrder}
                                    onPress={() => void respondToParts(true)}
                                    className="min-h-[48px] flex-1 items-center justify-center mt-3 rounded-[10px] px-3 bg-[#80b5f8]">
                                    <Text className="text-[15px] font-jakarta-bold text-[#111111]">Đồng ý</Text>
                                </Pressable>
                            </View>
                        </View>
                    ) : null}

                    {/* Đơn hoàn thành → xem hóa đơn và đánh giá */}
                    {activeOrder.status === "COMPLETED" ? (
                        <Pressable
                            accessibilityRole="button"
                            onPress={() => router.push({
                                pathname: "/(tabs)/(CustomerTab)/bill",
                                params: { orderId: activeOrder._id },
                            })}
                            className="min-h-[48px] items-center justify-center mt-3 rounded-[10px] px-3 bg-[#80b5f8]">
                            <Text className="text-[15px] font-jakarta-bold text-[#111111]">Xem hóa đơn và đánh giá</Text>
                        </Pressable>
                    ) : null}

                    {/* Chỉ được hủy khi PENDING hoặc ACCEPTED */}
                    {activeOrder.status === "PENDING" || activeOrder.status === "ACCEPTED" ? (
                        <Pressable
                            accessibilityRole="button"
                            disabled={isUpdatingOrder}
                            onPress={cancelOrder}
                            className="min-h-[48px] items-center justify-center mt-3 rounded-[10px] px-3 border border-[#b42318] bg-white">
                            <Text className="text-[15px] font-jakarta-bold text-[#b42318]">
                                {isUpdatingOrder ? "Đang xử lý..." : "Hủy đơn"}
                            </Text>
                        </Pressable>
                    ) : null}

                    {activeOrder.technicianLocation?.updatedAt ? (
                        <Text className="mt-3 text-right text-xs text-[#777777] font-jakarta">
                            Vị trí cập nhật lúc{" "}
                            {new Date(activeOrder.technicianLocation.updatedAt).toLocaleTimeString("vi-VN")}
                        </Text>
                    ) : null}
                </DraggableOrderSheet>
                <TechnicianSelectionModal
                    visible={isCandidateModalVisible}
                    candidates={technicianCandidates}
                    selectedTechnicianId={selectedTechnicianId}
                    isSubmitting={isSubmitting}
                    isReselection={needsTechnicianReselection}
                    onClose={closeCandidateModal}
                    onSelect={setSelectedTechnicianId}
                    onConfirm={() => {
                        if (selectedTechnicianId) {
                            void selectTechnician(selectedTechnicianId);
                        }
                    }} />
            </View>
        );
    }

    // ===== CHẾ ĐỘ A: ĐẶT LỊCH =====
    return (
        <View className="flex-1 bg-[#eeeeee]">
            {/* Bản đồ chọn điểm đón */}
            <View className="relative bg-[#e8e5dc]" style={{ height: mapHeight }}>
                <LeafletMap
                    location={pickupLocation}
                    onPickLocation={({ latitude, longitude }) => {
                        try {
                            setPickupLocationFromMapCoordinates(latitude, longitude);
                        } catch {
                            // The hook exposes the validation message through locationError.
                        }
                    }} />
                <View
                    pointerEvents="box-none"
                    className="absolute top-0 left-0 right-0 z-10 flex-col gap-2 px-4 pt-12">
                    {/* Ô nhập địa chỉ và nút tìm */}
                    <View className="flex-row items-center gap-2">
                        <BackButton />
                        <View className="h-[52px] flex-1 flex-row items-center rounded-[14px] bg-white px-3 shadow-md">
                            <Image
                                source={icons.location}
                                resizeMode="contain"
                                className="mr-2 h-6 w-6" />
                            <TextInput
                                accessibilityLabel="Địa chỉ điểm đón"
                                editable={!isSearchingLocation}
                                onChangeText={handlePickupAddressChange}
                                onSubmitEditing={() => void searchPickupLocation()}
                                returnKeyType="search"
                                placeholder="Nhập vị trí của bạn"
                                placeholderTextColor="#858585"
                                value={pickupAddress}
                                className="h-full flex-1 p-0 text-[14px] font-jakarta-semibold text-[#333333]" />
                            {/* Nút xóa nhanh nội dung địa chỉ, đặt ngay cạnh ô nhập. */}
                            {pickupAddress.length > 0 && !isSearchingLocation ? (
                                <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel="Xóa địa chỉ"
                                    onPress={() => handlePickupAddressChange("")}
                                    className="ml-2 h-8 w-8 items-center justify-center rounded-full bg-[#f2f2f2]">
                                    <Image source={icons.close} className="h-4 w-4" resizeMode="contain" />
                                </Pressable>
                            ) : null}
                        </View>
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Tìm địa chỉ trên bản đồ"
                            disabled={isSearchingLocation}
                            onPress={() => void searchPickupLocation()}
                            className="min-w-[52px] h-12 items-center justify-center rounded-[14px] bg-[#e8f5ef]">
                            {isSearchingLocation ? (
                                <ActivityIndicator color="#16835d" />
                            ) : (
                                <Text className="text-sm font-jakarta-bold text-[#16835d]">Tìm</Text>
                            )}
                        </Pressable>
                    </View>
                    {/* Danh sách gợi ý kiểu Google Maps, lấy từ OpenStreetMap/Nominatim. */}
                    {addressSuggestions.length > 0 ? (
                        <View className="overflow-hidden rounded-[12px] bg-white shadow-md">
                            {addressSuggestions.map((suggestion) => (
                                <Pressable
                                    key={suggestion.placeId}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Chọn địa chỉ ${suggestion.displayName}`}
                                    onPress={() => selectAddressSuggestion(suggestion)}
                                    className="border-b border-[#eeeeee] px-3 py-2.5">
                                    <Text numberOfLines={2} className="text-[13px] text-[#333333] font-jakarta">
                                        {suggestion.displayName}
                                    </Text>
                                </Pressable>
                            ))}
                        </View>
                    ) : null}
                    {locationError ? (
                        <Text accessibilityRole="alert" className="rounded-[10px] bg-white px-3 py-2 text-[13px] text-[#b42318] font-jakarta">
                            {locationError}
                        </Text>
                    ) : null}
                </View>

                {/* Nút định vị GPS */}
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Định vị vị trí hiện tại bằng GPS"
                    onPress={requestCurrentLocation}
                    className="absolute right-[18px] bottom-[38px] w-12 h-12 items-center justify-center rounded-full bg-white shadow-md">
                    <Image
                        source={icons.targetLocation}
                        className="h-7 w-7"
                        resizeMode="contain" />
                </Pressable>
            </View>

            {/* Nền phía dưới đồng bộ với sheet đơn đang thực hiện. */}
            <View className="flex-1 -mt-[22px] overflow-hidden rounded-t-[28px] bg-white">
                <ScrollView
                    bounces={false}
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={{ paddingTop: 10, paddingBottom: 14 }}
                    contentContainerClassName="px-[22px]"
                    className="flex-1">
                    <InfoSection title="Thông tin xe" rows={vehicleRows} />
                    <View className="mx-[-22px] mb-3 h-[7px] bg-[#e7e7e7]" />
                    <InfoSection title="Mô tả dịch vụ" rows={serviceRows} />
                </ScrollView>

                {/* Phần cố định dưới cùng: thanh toán, giá, nút tìm kỹ thuật viên */}
                <View className="border-t border-[#e9e9e9] bg-white px-[22px] pt-2.5 pb-2">
                    <View accessibilityLabel="Phương thức thanh toán đã chọn"
                        className="min-h-[58px] flex-row items-center justify-between mb-2 rounded-xl bg-white px-3 py-2">
                        <View className="flex-row items-center gap-2.5">
                            <Image source={icons.payment}
                                resizeMode="contain"
                                className="mr-2 h-10 w-10" />
                            <View>
                                <Text className="text-xs text-[#777777] font-jakarta">Phương thức thanh toán</Text>
                                <Text className="mt-0.5 text-base font-jakarta-bold text-[#222222]">
                                    {paymentMethod === "cash" ? "Tiền mặt" : "VNPay"}
                                </Text>
                            </View>
                        </View>
                    </View>

                    <View className="min-h-[78px] flex-row items-center justify-between gap-3">
                        <View className="flex-1">
                            <Text className="text-[17px] font-jakarta-bold text-[#111111]">Chi phí</Text>
                            <Text className="mt-0.5 text-[17px] font-jakarta-bold text-[#38c98d]">
                                Ước tính: {estimatedPrice.toLocaleString("vi-VN")} VND
                            </Text>
                        </View>
                        <Pressable
                            accessibilityRole="button"
                            disabled={isSubmitting}
                            onPress={() => {
                                setSelectedTechnicianId(null);
                                void submitBooking();
                            }}
                            className="min-w-[145px] min-h-[58px] items-center justify-center rounded-[13px] bg-[#a9dfff] px-[18px]">
                            {isSubmitting ? (
                                <ActivityIndicator color="#fff" />
                            ) : (
                                <Text className="text-[17px] font-jakarta-bold text-[#111111]">Tìm kỹ thuật viên</Text>
                            )}
                        </Pressable>
                    </View>
                </View>
            </View>
            <TechnicianSelectionModal
                visible={isCandidateModalVisible}
                candidates={technicianCandidates}
                selectedTechnicianId={selectedTechnicianId}
                isSubmitting={isSubmitting}
                isReselection={false}
                onClose={closeCandidateModal}
                onSelect={setSelectedTechnicianId}
                onConfirm={() => {
                    if (selectedTechnicianId) {
                        void selectTechnician(selectedTechnicianId);
                    }
                }} />
        </View>
    );
};

export default BookScreen;
