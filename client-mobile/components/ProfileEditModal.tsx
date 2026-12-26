import { useState } from "react";
import { KeyboardAvoidingView, Modal, Pressable, Text, View } from "react-native";
import { vehicleTypes } from "../constants/data";
import { useAuth, type Vehicle } from "../context/AuthContext";
import { normalizeVietnamPhoneNumber } from "../utils/auth";
import { showAlert } from "../utils/notify";
import { FormInput } from "./InputField";
import KeyboardScrollView from "./KeyboardScrollView";

type ProfileEditModalProps = {
    visible: boolean;
    onClose: () => void;
    includeVehicles?: boolean;
};

const ProfileEditModal = ({
    visible,
    onClose,
    includeVehicles = true,
}: ProfileEditModalProps) => {
    const { user, updateProfile } = useAuth();
    const [fullName, setFullName] = useState(user?.fullName ?? "");
    const [phone, setPhone] = useState(user?.phone ?? "");
    const [email, setEmail] = useState(user?.email ?? "");
    const [vehicles, setVehicles] = useState<Vehicle[]>(() =>
        (user?.vehicles ?? []).map((vehicle) => ({ ...vehicle })),
    );
    const [isSaving, setIsSaving] = useState(false);

    const close = () => {
        if (isSaving) return;
        setFullName(user?.fullName ?? "");
        setPhone(user?.phone ?? "");
        setEmail(user?.email ?? "");
        setVehicles((user?.vehicles ?? []).map((vehicle) => ({ ...vehicle })));
        onClose();
    };

    const save = async () => {
        if (!user) return;

        const nextFullName = fullName.trim();
        if (!nextFullName) {
            showAlert("Thiếu tên tài khoản", "Vui lòng nhập tên tài khoản.");
            return;
        }
        if (includeVehicles && vehicles.length > 1) {
            showAlert("Quá số lượng xe", "Bạn chỉ có thể lưu tối đa 1 xe.");
            return;
        }
        if (includeVehicles && vehicles.some((vehicle) => !vehicle.make.trim())) {
            showAlert("Thiếu hãng xe", "Vui lòng nhập hãng xe hoặc xóa xe chưa hoàn tất.");
            return;
        }

        const savedPhone = user.phone ?? "";
        const phoneChanged = phone.trim() !== savedPhone;
        const normalizedPhone = phoneChanged ? normalizeVietnamPhoneNumber(phone) : null;
        if (phoneChanged && !normalizedPhone) {
            showAlert(
                "Số điện thoại không hợp lệ",
                "Vui lòng nhập số điện thoại di động Việt Nam gồm 10 số.",
            );
            return;
        }
        const savedEmail = user.email ?? "";
        const nextEmail = email.trim().toLowerCase();
        if (nextEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
            showAlert("Email không hợp lệ", "Vui lòng nhập địa chỉ email hợp lệ.");
            return;
        }
        const emailChanged = nextEmail !== savedEmail.toLowerCase();
        const nextPhone = phoneChanged ? normalizedPhone ?? "" : savedPhone;
        if (!nextPhone && !nextEmail) {
            showAlert("Thiếu thông tin liên hệ", "Tài khoản cần có ít nhất số điện thoại hoặc email.");
            return;
        }

        const nextVehicles = vehicles.map((vehicle) => ({
            ...vehicle,
            make: vehicle.make.trim(),
            plate: vehicle.plate?.trim().toUpperCase() ?? "",
        }));
        const comparableVehicles = (items: Vehicle[]) => items.map(({ vehicleType, make, plate }) => ({
            vehicleType,
            make: make.trim(),
            plate: plate?.trim().toUpperCase() ?? "",
        }));
        const vehiclesChanged = includeVehicles
            && JSON.stringify(comparableVehicles(nextVehicles))
            !== JSON.stringify(comparableVehicles(user.vehicles ?? []));
        const fullNameChanged = nextFullName !== user.fullName.trim();

        if (!fullNameChanged && !phoneChanged && !emailChanged && !vehiclesChanged) {
            onClose();
            return;
        }

        setIsSaving(true);
        try {
            const updatedUser = await updateProfile({
                ...(fullNameChanged ? { fullName: nextFullName } : {}),
                ...(phoneChanged && normalizedPhone ? { phone: normalizedPhone } : {}),
                ...(emailChanged ? { email: nextEmail } : {}),
                ...(vehiclesChanged ? { vehicles: nextVehicles } : {}),
            });
            setFullName(updatedUser.fullName);
            setPhone(updatedUser.phone ?? "");
            setEmail(updatedUser.email ?? "");
            setVehicles((updatedUser.vehicles ?? []).map((vehicle) => ({ ...vehicle })));
            onClose();
            showAlert(
                "Đã lưu",
                includeVehicles
                    ? "Thông tin tài khoản và xe của bạn đã được cập nhật."
                    : "Thông tin tài khoản của bạn đã được cập nhật.",
            );
        } catch (error) {
            showAlert(
                "Không thể lưu thông tin",
                error instanceof Error ? error.message : "Vui lòng thử lại.",
            );
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            onRequestClose={close}>
            <KeyboardAvoidingView
                behavior="padding"
                className="flex-1 justify-center bg-black/40 px-5 py-8">
                <View className="max-h-[90%] w-full rounded-2xl bg-white p-5">
                    <Text className="mb-4 text-center text-xl text-black font-jakarta-bold">
                        Sửa thông tin tài khoản
                    </Text>
                    <KeyboardScrollView
                        fit
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}>
                        <FormInput
                            label="Họ và tên"
                            required
                            value={fullName}
                            onChangeText={setFullName}
                            placeholder="Họ và tên" />
                        <FormInput
                            label="Số điện thoại"
                            value={phone}
                            onChangeText={setPhone}
                            placeholder="Nhập số điện thoại"
                            keyboardType="phone-pad" />
                        <FormInput
                            label="Email"
                            value={email}
                            onChangeText={setEmail}
                            placeholder="Nhập email"
                            keyboardType="email-address"
                            autoCapitalize="none" />

                        {includeVehicles ? (
                            <>
                                <View className="mb-2 mt-1 flex-row items-center justify-between">
                                    <Text className="text-lg text-black font-jakarta-semibold">Xe của tôi</Text>
                                    <Text className="text-sm text-[#777777] font-jakarta">{vehicles.length}/1</Text>
                                </View>
                                {vehicles.map((vehicle, index) => (
                                    <View
                                        key={vehicle._id ?? `vehicle-${index}`}
                                        className="mb-3 rounded-xl border border-neutral-200 p-3">
                                        <View className="mb-2 flex-row items-center justify-between">
                                            <Text className="text-base text-black font-jakarta-semibold">
                                                Xe {index + 1}
                                            </Text>
                                            <Pressable
                                                accessibilityRole="button"
                                                accessibilityLabel={`Xóa xe ${index + 1}`}
                                                onPress={() => setVehicles((current) =>
                                                    current.filter((_, vehicleIndex) => vehicleIndex !== index)
                                                )}>
                                                <Text className="text-[#b42318] font-jakarta-semibold">Xóa</Text>
                                            </Pressable>
                                        </View>
                                        <View className="mb-2 flex-row gap-2">
                                            {vehicleTypes.map((type) => (
                                                <Pressable
                                                    key={type.id}
                                                    accessibilityRole="button"
                                                    accessibilityState={{ selected: vehicle.vehicleType === type.id }}
                                                    onPress={() => setVehicles((current) =>
                                                        current.map((item, vehicleIndex) => vehicleIndex === index
                                                            ? { ...item, vehicleType: type.id as Vehicle["vehicleType"] }
                                                            : item)
                                                    )}
                                                    className={`rounded-full border px-4 py-2 ${vehicle.vehicleType === type.id
                                                        ? "border-[#1677a8] bg-[#eaf7fc]"
                                                        : "border-neutral-200 bg-white"
                                                        }`}>
                                                    <Text className="text-black font-jakarta">{type.label}</Text>
                                                </Pressable>
                                            ))}
                                        </View>
                                        <FormInput
                                            label="Hãng xe"
                                            required
                                            value={vehicle.make}
                                            onChangeText={(make) => setVehicles((current) =>
                                                current.map((item, vehicleIndex) => vehicleIndex === index
                                                    ? { ...item, make }
                                                    : item)
                                            )}
                                            placeholder="Nhập hãng xe" />
                                        <FormInput
                                            label="Biển số xe"
                                            value={vehicle.plate ?? ""}
                                            onChangeText={(plate) => setVehicles((current) =>
                                                current.map((item, vehicleIndex) => vehicleIndex === index
                                                    ? { ...item, plate }
                                                    : item)
                                            )}
                                            placeholder="Ví dụ: 59A-123.45"
                                            autoCapitalize="characters" />
                                    </View>
                                ))}
                                {vehicles.length < 1 ? (
                                    <Pressable
                                        accessibilityRole="button"
                                        onPress={() => setVehicles((current) => [
                                            ...current,
                                            { vehicleType: "motorcycle", make: "", plate: "" },
                                        ])}
                                        className="mb-2 items-center rounded-lg border border-[#1677a8] py-3">
                                        <Text className="text-[#1677a8] font-jakarta-semibold">Thêm xe</Text>
                                    </Pressable>
                                ) : null}
                            </>
                        ) : null}
                    </KeyboardScrollView>
                    <View className="mt-3 flex-row justify-end gap-3">
                        <Pressable
                            accessibilityRole="button"
                            disabled={isSaving}
                            onPress={close}
                            className="items-center justify-center rounded-lg bg-neutral-100 px-4 py-3">
                            <Text className="text-black font-jakarta-medium">Hủy</Text>
                        </Pressable>
                        <Pressable
                            accessibilityRole="button"
                            disabled={isSaving}
                            onPress={save}
                            className={`items-center justify-center rounded-lg bg-[#a9e1ff] px-4 py-3 ${isSaving ? "opacity-50" : ""}`}>
                            <Text className="text-black font-jakarta-semibold">
                                {isSaving ? "Đang lưu..." : "Lưu thay đổi"}
                            </Text>
                        </Pressable>
                    </View>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
};

export default ProfileEditModal;
