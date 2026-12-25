import { useSafeAreaInsets } from "react-native-safe-area-context";
import KeyboardScrollView from "../../../../components/KeyboardScrollView";
import { Pressable, Text, View } from "react-native";
import { Redirect, router } from "expo-router";
import { useAuth } from "../../../../context/AuthContext";
import { confirmAction } from "../../../../utils/notify";
import { AccountField } from "../../../../components/InputField"
import CustomerTabBar from "../../../../components/CustomerTabBar";
import ChangePasswordModal from "../../../../components/ChangePasswordModal";
import UserAvatar from "../../../../components/UserAvatar";
import EditAccountModal from "../../../../components/EditAccountModal";

const Account = () => {
    const insets = useSafeAreaInsets(); // chừa đúng phần tai thỏ / thanh trạng thái
    const { isLoaded, isSignedIn, user, signOut } = useAuth();

    // Thông tin lấy từ server (GET /api/auth/me), số điện thoại dạng 0901234567
    const savedPhone = user?.phone ?? "";
    const email = user?.email ?? "";
    const fullName = user?.fullName?.trim() || "Tên chưa cập nhật";

    if (!isLoaded) return null;
    if (!isSignedIn || !user) return <Redirect href="/(auth)/sign-in" />;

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
                        value={savedPhone || "Chưa có số điện thoại"}
                        accessibilityLabel="Số điện thoại" />
                    <AccountField
                        label="Email"
                        value={email || "Chưa có email"}
                        accessibilityLabel="Email" />
                    <View className="mt-2 flex-row items-center justify-between">
                        <EditAccountModal />
                        <ChangePasswordModal />
                    </View>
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
