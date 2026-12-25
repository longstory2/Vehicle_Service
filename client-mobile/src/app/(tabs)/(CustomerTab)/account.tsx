import { useSafeAreaInsets } from "react-native-safe-area-context";
import KeyboardScrollView from "../../../../components/KeyboardScrollView";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Redirect, router } from "expo-router";
import { useAuth } from "../../../../context/AuthContext";
import { confirmAction } from "../../../../utils/notify";
import { AccountField } from "../../../../components/InputField";
import CustomerTabBar from "../../../../components/CustomerTabBar";
import ChangePasswordModal from "../../../../components/ChangePasswordModal";
import UserAvatar from "../../../../components/UserAvatar";
import ProfileEditModal from "../../../../components/ProfileEditModal";

const Account = () => {
    const insets = useSafeAreaInsets(); // chừa đúng phần tai thỏ / thanh trạng thái
    const { isLoaded, isSignedIn, user, signOut } = useAuth();
    const [isEditVisible, setIsEditVisible] = useState(false);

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
                    <View className="gap-2">
                        <Text className="text-lg text-black font-jakarta-semibold">Xe của tôi</Text>
                        {user.vehicles?.length ? user.vehicles.map((vehicle, index) => (
                            <View
                                key={vehicle._id ?? `${vehicle.vehicleType}-${vehicle.make}-${index}`}
                                className="rounded-xl bg-neutral-100 p-3">
                                <Text className="text-black font-jakarta">
                                    {vehicle.vehicleType === "car" ? "Ô tô" : "Xe máy"} · {vehicle.make}
                                    {vehicle.plate ? ` · ${vehicle.plate}` : ""}
                                </Text>
                            </View>
                        )) : (
                            <View className="rounded-xl bg-neutral-100 p-3">
                                <Text className="text-[#777777] font-jakarta">Chưa thêm xe</Text>
                            </View>
                        )}
                    </View>
                    <View className="mt-4 flex-row items-center justify-between">
                        <Pressable
                            accessibilityRole="button"
                            onPress={() => setIsEditVisible(true)}
                            className="py-1">
                            <Text className="text-base font-jakarta-semibold text-[#1677a8]">Sửa thông tin</Text>
                        </Pressable>
                        <ChangePasswordModal triggerClassName="py-1" />
                    </View>
                </View>

                <Pressable
                    accessibilityRole="button"
                    className="mt-auto items-center rounded-lg border border-[#fecaca] bg-[#fff1f0] py-3"
                    onPress={handleSignOut}>
                    <Text className="text-[#b42318] font-jakarta">Đăng xuất</Text>
                </Pressable>
            </KeyboardScrollView>
            <ProfileEditModal
                visible={isEditVisible}
                onClose={() => setIsEditVisible(false)} />
            <CustomerTabBar activeTab="account" />
        </View>
    );
};

export default Account;
