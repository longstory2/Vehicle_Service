import { useSafeAreaInsets } from "react-native-safe-area-context";
import KeyboardScrollView from "../../../../components/KeyboardScrollView";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Redirect, router } from "expo-router";
import { useAuth } from "../../../../context/AuthContext";
import { normalizeVietnamPhoneNumber } from "../../../../utils/auth";
import { confirmAction, showAlert } from "../../../../utils/notify";
import { AccountField } from "../../../../components/InputField"
import CustomerTabBar from "../../../../components/CustomerTabBar";
import ChangePasswordModal from "../../../../components/ChangePasswordModal";
import UserAvatar from "../../../../components/UserAvatar";

const Account = () => {
    const insets = useSafeAreaInsets(); // chừa đúng phần tai thỏ / thanh trạng thái
    const { isLoaded, isSignedIn, user, signOut, updateProfile } = useAuth();
    const [phoneNumberDraft, setPhoneNumberDraft] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    // Thông tin lấy từ server (GET /api/auth/me), số điện thoại dạng 0901234567
    const savedPhone = user?.phone ?? "";
    const email = user?.email ?? "";
    const fullName = user?.fullName?.trim() || "Tên chưa cập nhật";

    const phoneNumber = phoneNumberDraft ?? savedPhone;

    if (!isLoaded) return null;
    if (!isSignedIn || !user) return <Redirect href="/(auth)/sign-in" />;

    const hasPhoneChanges = phoneNumber.trim() !== savedPhone;

    const handleSavePhone = async () => {
        const normalizedPhone = normalizeVietnamPhoneNumber(phoneNumber);
        if (!normalizedPhone) {
            showAlert(
                "Số điện thoại không hợp lệ",
                "Vui lòng nhập số điện thoại di động Việt Nam gồm 10 số.",
            );
            return;
        }

        setIsSaving(true);
        try {
            // PUT /api/auth/me: server chuẩn hóa và lưu số điện thoại
            await updateProfile({ phone: phoneNumber });
            setPhoneNumberDraft(null);
            showAlert("Đã lưu", "Số điện thoại của bạn đã được cập nhật.");
        } catch (error) {
            showAlert(
                "Không thể lưu thông tin",
                error instanceof Error ? error.message : "Vui lòng thử lại.",
            );
        } finally {
            setIsSaving(false);
        }
    };

    const handleSignOut = () => {
        // Đăng xuất JWT: chỉ xóa token trên máy, không cần gọi server
        confirmAction("Đăng xuất", "Bạn có chắc muốn đăng xuất khỏi tài khoản?", "Đăng xuất", async () => {
            await signOut();
            router.replace("/(auth)/sign-in");
        });
    };

    return (
        <View className="flex-1 bg-white">
            <KeyboardScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 8 }} contentContainerClassName="px-6 pb-4">
                <View className="h-12 flex-row items-center justify-center">
                    <Text className="text-[22px] text-black font-jakarta-bold">Tài khoản</Text>
                </View>

                <View className="mt-5 items-center">
                    <UserAvatar fullName={fullName} size={96} />
                    <Text className="mt-3 text-lg text-black font-jakarta-semibold">
                        {fullName}
                    </Text>
                </View>

                <View className="mt-6">
                    <AccountField
                        label="Số điện thoại"
                        value={phoneNumber}
                        onChangeText={setPhoneNumberDraft}
                        editable
                        keyboardType="phone-pad"
                        accessibilityLabel="Số điện thoại" />
                    {hasPhoneChanges && (
                        <Pressable
                            accessibilityRole="button"
                            className={`mb-3 items-center rounded-lg bg-[#a9e1ff] py-3 ${isSaving ? "opacity-50" : ""}`}
                            disabled={isSaving}
                            onPress={handleSavePhone}>
                            <Text className="text-black font-jakarta-semibold">
                                {isSaving ? "Đang lưu..." : "Lưu thay đổi"}
                            </Text>
                        </Pressable>
                    )}
                    <AccountField
                        label="Email"
                        value={email || "Chưa có email"}
                        accessibilityLabel="Email" />
                    <ChangePasswordModal />
                </View>

                <Pressable
                    accessibilityRole="button"
                    className="mt-auto items-center rounded-lg border border-[#fecaca] bg-[#fff1f0] py-3"
                    onPress={handleSignOut}>
                    <Text className="text-[#b42318] font-jakarta">Đăng xuất</Text>
                </Pressable>
            </KeyboardScrollView>
            <CustomerTabBar activeTab="account" />
        </View>
    );
};

export default Account;
