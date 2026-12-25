import { useState } from "react";
import { KeyboardAvoidingView, Modal, Pressable, Text, View } from "react-native";
import { useAuth } from "../context/AuthContext";
import { normalizeVietnamPhoneNumber } from "../utils/auth";
import { showAlert } from "../utils/notify";
import { FormInput } from "./InputField";
import KeyboardScrollView from "./KeyboardScrollView";

const EditAccountModal = () => {
    const { user, updateProfile } = useAuth();
    const [isVisible, setIsVisible] = useState(false);
    const [fullName, setFullName] = useState("");
    const [phone, setPhone] = useState("");
    const [email, setEmail] = useState("");
    const [isSaving, setIsSaving] = useState(false);

    const openModal = () => {
        setFullName(user?.fullName ?? "");
        setPhone(user?.phone ?? "");
        setEmail(user?.email ?? "");
        setIsVisible(true);
    };

    const closeModal = () => {
        if (isSaving) return;
        setIsVisible(false);
    };

    const save = async () => {
        if (!user) return;

        const nextFullName = fullName.trim();
        if (!nextFullName) {
            showAlert("Thiếu tên tài khoản", "Vui lòng nhập tên tài khoản.");
            return;
        }

        const nextPhone = phone.trim();
        const savedPhone = user.phone ?? "";
        const phoneChanged = nextPhone !== savedPhone;
        const normalizedPhone = nextPhone ? normalizeVietnamPhoneNumber(nextPhone) : null;
        if (nextPhone && !normalizedPhone) {
            showAlert(
                "Số điện thoại không hợp lệ",
                "Vui lòng nhập số điện thoại di động Việt Nam gồm 10 số.",
            );
            return;
        }

        const nextEmail = email.trim().toLowerCase();
        if (nextEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
            showAlert("Email không hợp lệ", "Vui lòng nhập địa chỉ email hợp lệ.");
            return;
        }
        if (!nextPhone && !nextEmail) {
            showAlert("Thiếu thông tin liên hệ", "Tài khoản cần có ít nhất số điện thoại hoặc email.");
            return;
        }

        const fullNameChanged = nextFullName !== user.fullName.trim();
        const emailChanged = nextEmail !== (user.email ?? "").toLowerCase();
        if (!fullNameChanged && !phoneChanged && !emailChanged) {
            setIsVisible(false);
            return;
        }

        setIsSaving(true);
        try {
            await updateProfile({
                ...(fullNameChanged ? { fullName: nextFullName } : {}),
                ...(phoneChanged ? { phone: normalizedPhone ?? "" } : {}),
                ...(emailChanged ? { email: nextEmail } : {}),
            });
            setIsVisible(false);
            showAlert("Đã lưu", "Thông tin tài khoản của bạn đã được cập nhật.");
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
        <>
            <Pressable
                accessibilityRole="button"
                onPress={openModal}
                className="py-1">
                <Text className="text-base font-jakarta-semibold text-[#1677a8]">Sửa thông tin</Text>
            </Pressable>

            <Modal
                visible={isVisible}
                transparent
                animationType="fade"
                onRequestClose={closeModal}>
                <KeyboardAvoidingView
                    behavior="padding"
                    className="flex-1 justify-center bg-black/40 px-5 py-8">
                    <View className="w-full rounded-2xl bg-white p-5">
                        <Text className="mb-4 text-center text-xl font-jakarta-bold text-black">
                            Sửa thông tin
                        </Text>
                        <KeyboardScrollView
                            fit
                            keyboardShouldPersistTaps="handled"
                            showsVerticalScrollIndicator={false}>
                            <FormInput
                                label="Tên tài khoản"
                                required
                                value={fullName}
                                onChangeText={setFullName}
                                placeholder="Nhập tên tài khoản" />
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
                        </KeyboardScrollView>
                        <View className="mt-5 flex-row justify-end gap-3">
                            <Pressable
                                accessibilityRole="button"
                                disabled={isSaving}
                                onPress={closeModal}
                                className="items-center justify-center rounded-lg bg-neutral-100 px-4 py-3">
                                <Text className="text-black font-jakarta-medium">Hủy</Text>
                            </Pressable>
                            <Pressable
                                accessibilityRole="button"
                                disabled={isSaving}
                                onPress={save}
                                className={`items-center justify-center rounded-lg bg-[#a9e1ff] px-4 py-3 ${isSaving ? "opacity-50" : ""}`}>
                                <Text className="font-jakarta-semibold text-black">
                                    {isSaving ? "Đang lưu..." : "Lưu thay đổi"}
                                </Text>
                            </Pressable>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
        </>
    );
};

export default EditAccountModal;
