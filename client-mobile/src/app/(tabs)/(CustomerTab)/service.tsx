import KeyboardScrollView from "../../../../components/KeyboardScrollView";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Modal, ScrollView, Text, TouchableOpacity, View, } from "react-native";
import CustomButton from "../../../../components/CustomButton";
import { serviceCategories, vehicleTypes, type CatalogOption } from "../../../../constants/data";
import { images } from "../../../../constants/index";
import { icons } from "../../../../constants/icon";
import { router } from "expo-router";
import { FormInput } from "../../../../components/InputField";
import CustomerTabBar from "../../../../components/CustomerTabBar";
import { apiRequest } from "../../../../utils/api";
import { useAuth, type Vehicle } from "../../../../context/AuthContext";
type ServiceCategory = (typeof serviceCategories)[number];

type FormValues = Record<string, string>;

// Các phương thức thanh toán
const paymentMethods: CatalogOption[] = [
    { id: "cash", label: "Tiền mặt" },
    { id: "vnpay", label: "VNPay" },
];

// Dữ liệu một dịch vụ trả về từ server
type ServiceRecord = {
    _id: string;
    name: string;
    description: string;
    vehicleType: "motorbike" | "car";
    price: number;
    estimatedMinutes: number;
};

const DEFAULT_SERVICE_NAME = "Kiểm tra, chẩn đoán tại chỗ";

const ServiceScreen = () => {
    const { user } = useAuth();

    // ===== 1. Trạng thái =====
    const [activeCategory, setActiveCategory] = useState<ServiceCategory | null>(null); // khác null = form đang mở
    const [values, setValues] = useState<FormValues>({});
    const [openDropdown, setOpenDropdown] = useState<string | null>(null); // mỗi lúc chỉ mở 1 ô chọn
    const [services, setServices] = useState<ServiceRecord[]>([]);
    const [isLoadingServices, setIsLoadingServices] = useState(true);
    const [servicesError, setServicesError] = useState("");
    const [reloadServices, setReloadServices] = useState(0); // tăng giá trị để tải lại

    // ===== 2. Lọc dữ liệu theo loại xe =====
    // Form dùng "motorcycle", server dùng "motorbike" nên cần đổi tên khi so sánh
    // Form thay phụ tùng chỉ lấy dịch vụ có tên bắt đầu bằng "Thay" (quản lý trên Web Admin)
    const isPartsForm = activeCategory?.id === "parts";
    const compatibleServices = services.filter((item) =>
        (!values.vehicleType || item.vehicleType === (values.vehicleType === "motorcycle" ? "motorbike" : values.vehicleType))
        && (!isPartsForm || item.name.trim().toLocaleLowerCase("vi").startsWith("thay ")),
    );
    const defaultService = compatibleServices.find(
        (item) => item.name.trim().toLocaleLowerCase("vi") === DEFAULT_SERVICE_NAME.toLocaleLowerCase("vi"),
    );
    // Ưu tiên dịch vụ người dùng chọn, nếu không thì dùng dịch vụ mặc định
    const selectedServiceId = compatibleServices.some((item) => item._id === values.serviceId)
        ? values.serviceId
        : defaultService?._id ?? "";
    const selectedService = compatibleServices.find((item) => item._id === selectedServiceId);
    // ===== 3. Tải danh sách dịch vụ =====
    useEffect(() => {
        let isCurrent = true; // tránh cập nhật khi màn hình đã đóng

        const loadServices = async () => {
            setIsLoadingServices(true);
            setServicesError("");
            try {
                const data = await apiRequest<ServiceRecord[]>("/services");
                if (isCurrent) setServices(data);
            } catch (error) {
                if (isCurrent) {
                    setServicesError(error instanceof Error ? error.message : "Không thể tải danh sách dịch vụ.");
                }
            } finally {
                if (isCurrent) setIsLoadingServices(false);
            }
        };

        void loadServices();
        return () => {
            isCurrent = false;
        };
    }, [reloadServices]);

    // ===== 4. Xử lý form =====
    const vehicleValues = (vehicle?: Vehicle): FormValues =>
        vehicle
            ? { vehicleType: vehicle.vehicleType, vehicleMake: vehicle.make, plate: vehicle.plate ?? "" }
            : {};

    const openForm = (category: ServiceCategory) => {
        setActiveCategory(category);
        setValues({ paymentMethod: "cash", ...vehicleValues(user?.vehicles?.[0]) });
        setOpenDropdown(null);
    };

    const closeForm = () => {
        setActiveCategory(null);
        setOpenDropdown(null);
    };

    const updateValue = (field: string, value: string) => {
        setValues((current) => {
            // Đổi loại xe thì xóa hãng xe, dịch vụ, phụ tùng đã chọn
            if (field === "vehicleType") {
                return {
                    ...current,
                    vehicleType: value,
                    vehicleMake: "",
                    serviceId: "",
                };
            }

            return { ...current, [field]: value };
        });
    };

    const submitForm = () => {
        if (!activeCategory) return;

        if (isLoadingServices) {
            Alert.alert("Đang tải dịch vụ", "Vui lòng chờ tải xong danh sách dịch vụ rồi thử lại.");
            return;
        }
        if (servicesError) {
            Alert.alert("Không thể tải dịch vụ", "Vui lòng tải lại danh sách dịch vụ trước khi tiếp tục.");
            return;
        }

        // Kiểm tra trường bắt buộc
        const requiredFields = ["vehicleType", "vehicleMake", "plate", "serviceId"];
        if (activeCategory.id === "other") requiredFields.push("description");

        if (requiredFields.some((field) =>
            !(field === "serviceId" ? selectedServiceId : values[field])?.trim()
        )) {
            Alert.alert("Thiếu thông tin", "Vui lòng điền đầy đủ các trường bắt buộc.");
            return;
        }

        // Đơn dịch vụ: giá lấy theo dịch vụ trên server
        const service = services.find((item) => item._id === selectedServiceId);
        if (!service || service.vehicleType !== (values.vehicleType === "motorcycle" ? "motorbike" : values.vehicleType)) {
            Alert.alert("Dịch vụ không hợp lệ", "Vui lòng chọn dịch vụ phù hợp với loại xe.");
            return;
        }
        const params = {
            categoryId: activeCategory.id,
            vehicleTypeId: values.vehicleType,
            vehicleMakeId: values.vehicleMake.trim(),
            plate: values.plate.trim(),
            serviceId: service._id,
            serviceName: service.name,
            description: values.description?.trim() || "",
            estimatedPrice: String(service.price),
            paymentMethod: values.paymentMethod || "cash",
        };

        closeForm();
        router.push({ pathname: "/(tabs)/(CustomerTab)/book", params });
    };

    // ===== 5. Ô chọn (dropdown) dùng chung =====
    const renderSelect = (field: string, label: string, options: CatalogOption[]) => (
        <View key={field} className="mb-3">
            <Text className="mb-1.5 text-[16px] text-black font-jakarta-semibold">
                {label}<Text className="text-red-500">*</Text>
            </Text>
            <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ expanded: openDropdown === field }}
                onPress={() => setOpenDropdown(openDropdown === field ? null : field)}
                className="h-14 w-full flex-row items-center justify-between rounded-xl bg-[#f4f4f4] px-4">

                <Text className={`text-[16px] font-jakarta ${values[field] || (field === "serviceId" && selectedServiceId) ? "text-black" : "text-[#929292]"}`}>
                    {options.find((option) =>
                        option.id === (field === "serviceId" ? selectedServiceId : values[field])
                    )?.label || "Chọn"}
                </Text>

                <Image
                    source={openDropdown === field ? icons.up : icons.down}
                    className="h-5 w-5"
                    tintColor="#111111"
                    accessibilityElementsHidden
                    importantForAccessibility="no" />
            </TouchableOpacity>
            {openDropdown === field && (
                <View className="mt-1 rounded-xl border border-neutral-200 bg-white">
                    {options.map((option) => (
                        <TouchableOpacity
                            key={option.id}
                            accessibilityRole="button"
                            onPress={() => {
                                updateValue(field, option.id);
                                setOpenDropdown(null);
                            }}
                            className="border-b border-neutral-100 px-4 py-3 last:border-b-0">
                            <Text className="text-[15px] text-black font-jakarta">{option.label}</Text>
                        </TouchableOpacity>
                    ))}
                </View>
            )}
        </View>
    );

    // ===== 6. Giao diện =====
    return (
        <View className="flex-1">
            <ScrollView className="flex-1 bg-[#eeeeee]" showsVerticalScrollIndicator={false}>
                {/* Ảnh bìa và tiêu đề */}
                <View className="flex-1 bg-white">
                    <View className="relative w-full h-[250px]">
                        <Image source={images.signUpCar} className="z-0 h-[250px] w-full" />
                        <Text className="absolute bottom-5 left-5 text-2xl font-jakarta-bold text-black">
                            Các dịch vụ
                        </Text>
                    </View>
                </View>

                {/* 3 nút loại yêu cầu → mở form */}
                <View className="flex-row gap-3">
                    {serviceCategories.map((category) => (
                        <TouchableOpacity
                            key={category.id}
                            accessibilityRole="button"
                            onPress={() => openForm(category)}
                            className="min-h-[145px] flex-1 items-center justify-center rounded-xl bg-[#2795c8] px-2 py-4">
                            <Text className="text-[38px]">{category.icon}</Text>
                            <Text className="mt-3 text-center text-[14px] text-white font-jakarta-semibold">
                                {category.title}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </View>

                {/* Danh sách dịch vụ hiện có */}
                <View className="bg-white px-4 pb-5 mt-2">
                    <Text className="mb-3 text-lg text-black font-jakarta-bold">
                        Dịch vụ hiện có
                    </Text>
                    {isLoadingServices ? (
                        <View className="flex-row items-center py-3">
                            <ActivityIndicator color="#2795c8" />
                            <Text className="ml-2 text-[#666] font-jakarta">Đang tải dịch vụ...</Text>
                        </View>
                    ) : servicesError ? (
                        <View className="rounded-xl bg-[#fff1f0] p-4">
                            <Text className="text-[#b42318] font-jakarta">{servicesError}</Text>
                            <TouchableOpacity
                                accessibilityRole="button"
                                onPress={() => setReloadServices((current) => current + 1)}
                                className="mt-3 self-start">
                                <Text className="text-[#1677a8] font-jakarta-semibold">Thử lại</Text>
                            </TouchableOpacity>
                        </View>
                    ) : services.length === 0 ? (
                        <Text className="py-3 text-[#666] font-jakarta">Hiện chưa có dịch vụ nào.</Text>
                    ) : (
                        services.map((item) => (
                            <View key={item._id} className="mb-2 rounded-xl border border-neutral-200 bg-white p-4">
                                <View className="flex-row items-start justify-between">
                                    <Text className="flex-1 pr-3 text-[16px] text-black font-jakarta-semibold">
                                        {item.name}
                                    </Text>
                                    <Text className="text-[#1677a8] font-jakarta-semibold">
                                        {item.price.toLocaleString("vi-VN")} đ
                                    </Text>
                                </View>
                                <Text className="mt-1 text-sm text-[#666] font-jakarta">
                                    {item.vehicleType === "motorbike" ? "Xe máy" : "Ô tô"} · {item.estimatedMinutes} phút
                                </Text>
                                {item.description ? (
                                    <Text className="mt-1 text-sm text-[#666] font-jakarta">{item.description}</Text>
                                ) : null}
                            </View>
                        ))
                    )}
                </View>

                {/* Form đặt đơn */}
                <Modal
                    visible={activeCategory !== null}
                    transparent
                    animationType="fade"
                    onRequestClose={closeForm}>
                    <KeyboardAvoidingView
                        behavior="padding"
                        className="flex-1 justify-center bg-white/80 px-5 py-8">
                        <View className="w-full max-h-[88%] rounded-[36px] bg-white px-5 pb-5 pt-4">
                            {/* Tiêu đề form và nút đóng */}
                            <View className="mb-3 min-h-10 flex-row items-center justify-center">
                                <Text className="flex-1 text-center text-[16px] text-black font-jakarta-bold">
                                    {activeCategory?.id === "repair" ? "Đơn thông tin bảo dưỡng" : activeCategory?.id === "parts" ? "Đơn thông tin thay phụ tùng" : "Đơn thông tin các vấn đề"}
                                </Text>
                                <TouchableOpacity
                                    accessibilityRole="button"
                                    accessibilityLabel="Đóng biểu mẫu"
                                    onPress={closeForm}
                                    className="absolute right-0 h-10 w-10 items-center justify-center">
                                    <Image source={icons.close} className="h-6 w-6" resizeMode="contain" />
                                </TouchableOpacity>
                            </View>

                            {(user?.vehicles?.length ?? 0) > 1 ? (
                                <View className="mb-3 flex-row flex-wrap gap-2">
                                    {user?.vehicles?.map((vehicle) => (
                                        <TouchableOpacity
                                            key={vehicle._id ?? `${vehicle.vehicleType}-${vehicle.make}-${vehicle.plate}`}
                                            onPress={() =>
                                                setValues((current) => ({
                                                    ...current,
                                                    ...vehicleValues(vehicle),
                                                    serviceId: "", // xe khác loại thì chọn lại dịch vụ
                                                }))
                                            }
                                            className={`rounded-full border px-3 py-2 ${values.vehicleType === vehicle.vehicleType && values.vehicleMake === vehicle.make && values.plate === vehicle.plate ? "border-[#1677a8] bg-[#eaf7fc]" : "border-neutral-200"}`}>
                                            <Text className="text-black font-jakarta">
                                                {vehicle.vehicleType === "car" ? "Ô tô" : "Xe máy"} - {vehicle.make}
                                                {vehicle.plate ? ` - ${vehicle.plate}` : ""}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            ) : null}

                            <KeyboardScrollView fit
                                keyboardShouldPersistTaps="handled"
                                showsVerticalScrollIndicator={false}
                                contentContainerStyle={{ paddingBottom: 8 }}>
                                {renderSelect("vehicleType", "Loại xe", vehicleTypes)}
                                {/* Các ô dưới chỉ hiện sau khi chọn loại xe */}
                                {values.vehicleType ? (
                                    <>
                                        {compatibleServices.length > 0
                                            ? renderSelect(
                                                "serviceId",
                                                isPartsForm ? "Phụ tùng cần thay" : "Dịch vụ cần thực hiện",
                                                compatibleServices.map((item) => ({
                                                    id: item._id,
                                                    label: item.name,
                                                })),
                                            )
                                            : null}
                                        {compatibleServices.length > 0 && !isLoadingServices && !servicesError && !defaultService && !isPartsForm ? (
                                            <Text className="mb-3 text-sm text-[#b42318] font-jakarta">
                                                Không tìm thấy dịch vụ mặc định “{DEFAULT_SERVICE_NAME}” cho loại xe này.
                                                {" "}Vui lòng chọn dịch vụ khác.
                                            </Text>
                                        ) : null}
                                        {compatibleServices.length === 0 && !isLoadingServices && !servicesError ? (
                                            <Text className="mb-3 text-sm text-[#b42318] font-jakarta">
                                                Không có dịch vụ nào phù hợp với loại xe này.
                                            </Text>
                                        ) : null}
                                        {isLoadingServices ? (
                                            <View className="mb-3 flex-row items-center">
                                                <ActivityIndicator size="small" color="#2795c8" />
                                                <Text className="ml-2 text-sm text-[#666] font-jakarta">Đang tải lựa chọn dịch vụ...</Text>
                                            </View>
                                        ) : null}
                                        {servicesError ? (
                                            <View className="mb-3 rounded-xl bg-[#fff1f0] p-3">
                                                <Text className="text-sm text-[#b42318] font-jakarta">{servicesError}</Text>
                                                <TouchableOpacity
                                                    accessibilityRole="button"
                                                    onPress={() => setReloadServices((current) => current + 1)}
                                                    className="mt-2 self-start">
                                                    <Text className="text-[#1677a8] font-jakarta-semibold">Tải lại</Text>
                                                </TouchableOpacity>
                                            </View>
                                        ) : null}
                                        {selectedService ? (
                                            <View className="mb-3 rounded-xl bg-[#eaf7fc] p-3">
                                                <Text className="text-[#1677a8] font-jakarta-semibold">
                                                    Giá dự kiến: {selectedService.price.toLocaleString("vi-VN")} đ
                                                </Text>
                                                <Text className="mt-1 text-sm text-[#555] font-jakarta">
                                                    Thời gian dự kiến: {selectedService.estimatedMinutes} phút
                                                </Text>
                                                {selectedService.description ? (
                                                    <Text className="mt-1 text-sm text-[#555] font-jakarta">{selectedService.description}</Text>
                                                ) : null}
                                            </View>
                                        ) : null}
                                        {renderSelect("paymentMethod", "Phương thức thanh toán", paymentMethods)}
                                    </>
                                ) : null}
                                <FormInput
                                    label="Hãng xe"
                                    required
                                    value={values.vehicleMake || ""}
                                    onChangeText={(value) => updateValue("vehicleMake", value)}
                                    placeholder="Nhập hãng xe" />
                                <FormInput
                                    label="Biển số xe"
                                    required
                                    value={values.plate || ""}
                                    onChangeText={(value) => updateValue("plate", value)}
                                    placeholder="Nhập biển số xe" />
                                <FormInput
                                    label="Mô tả"
                                    required={activeCategory?.id === "other"}
                                    value={values.description || ""}
                                    onChangeText={(value) => updateValue("description", value)}
                                    placeholder="Nhập mô tả"
                                    multiline />
                            </KeyboardScrollView>

                            <CustomButton
                                title="Tiếp theo"
                                onPress={submitForm}
                                className="mt-2 w-4/5 self-center rounded-2xl bg-[#a9e1ff] py-4 shadow-none"
                                textVariant="primary" />
                        </View>
                    </KeyboardAvoidingView>
                </Modal>
            </ScrollView>
            <CustomerTabBar activeTab="service" />
        </View>
    );
};

export default ServiceScreen;
