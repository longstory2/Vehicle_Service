// Kỹ thuật viên: hồ sơ, điểm uy tín, mật khẩu
import { useSafeAreaInsets } from "react-native-safe-area-context";
import KeyboardScrollView from "../../../../components/KeyboardScrollView";
import { useCallback, useState } from "react";
import {
    Pressable,
    Text,
    View,
} from "react-native";
import { Redirect, router, useFocusEffect } from "expo-router";
import { useAuth } from "../../../../context/AuthContext";
import { AccountField } from "../../../../components/InputField";
import BackButton from "../../../../components/BackButton";
import { confirmAction } from "../../../../utils/notify";
import ChangePasswordModal from "../../../../components/ChangePasswordModal";
import { apiRequest } from "../../../../utils/api";
import UserAvatar from "../../../../components/UserAvatar";
import ProfileEditModal from "../../../../components/ProfileEditModal";

type TechnicianRating = {
    ratingAvg: number;
    ratingCount: number;
};

type TechnicianProfile = {
    specialty: "motorbike" | "car" | "both";
};

const SPECIALTY_LABELS: Record<TechnicianProfile["specialty"], string> = {
    motorbike: "Xe máy",
    car: "Ô tô",
    both: "Xe máy + Ô tô",
};

const Account = () => {
    const insets = useSafeAreaInsets(); // chừa đúng phần tai thỏ / thanh trạng thái
    // ===== 1. Trạng thái =====
    const { isLoaded, isSignedIn, user, signOut } = useAuth();
    const [isEditVisible, setIsEditVisible] = useState(false);
    const [rating, setRating] = useState<TechnicianRating | null>(null);
    const [ratingError, setRatingError] = useState("");
    const [isLoadingRating, setIsLoadingRating] = useState(true);
    const [profile, setProfile] = useState<TechnicianProfile | null>(null);
    const [profileError, setProfileError] = useState("");
    const [isLoadingProfile, setIsLoadingProfile] = useState(true);

    // Thông tin lấy từ server (GET /api/auth/me), số điện thoại dạng 0901234567
    const savedPhone = user?.phone ?? "";
    const email = user?.email ?? "";
    const fullName = user?.fullName?.trim() || "Tên chưa cập nhật";

    // ===== 2. Tải hồ sơ và điểm uy tín mỗi khi mở màn hình =====
    useFocusEffect(
        useCallback(() => {
            let isCurrent = true;

            // Tải chuyên môn của tài khoản hiện tại.
            // Các trường này ở màn hình chỉ hiển thị, không cho kỹ thuật viên sửa.
            const loadProfile = async () => {
                setIsLoadingProfile(true);
                setProfileError("");
                try {
                    const data = await apiRequest<TechnicianProfile | null>("/technicians/profile");
                    if (isCurrent) setProfile(data);
                } catch (error) {
                    if (isCurrent) {
                        setProfileError(
                            error instanceof Error ? error.message : "Không tải được chuyên môn và kỹ năng.",
                        );
                    }
                } finally {
                    if (isCurrent) setIsLoadingProfile(false);
                }
            };

            const loadRating = async () => {
                setIsLoadingRating(true);
                setRatingError("");
                try {
                    const data = await apiRequest<TechnicianRating>("/technicians/rating");
                    if (isCurrent) setRating(data);
                } catch (error) {
                    if (isCurrent) {
                        setRatingError(
                            error instanceof Error ? error.message : "Không tải được điểm uy tín.",
                        );
                    }
                } finally {
                    if (isCurrent) setIsLoadingRating(false);
                }
            };

            void loadProfile();
            void loadRating();
            return () => {
                isCurrent = false;
            };
        }, []),
    );

    if (!isLoaded) return null;
    if (!isSignedIn || !user) return <Redirect href="/(auth)/sign-in" />;

    // ===== 3. Đăng xuất =====
    const handleSignOut = () => {
        // Đăng xuất JWT: chỉ xóa token trên máy, không cần gọi server
        confirmAction("Đăng xuất", "Bạn có chắc muốn đăng xuất khỏi tài khoản?", "Đăng xuất", async () => {
            await signOut();
            router.replace("/(auth)/sign-in");
        });
    };

    // ===== 4. Giao diện =====
    return (
        <KeyboardScrollView
            className="flex-1 bg-white px-6"
            contentContainerStyle={{ flexGrow: 1, paddingBottom: 20, paddingTop: insets.top + 8 }}>
            {/* Tiêu đề */}
            <View className="h-12 flex-row items-center justify-center">
                <BackButton style={{ position: "absolute", left: 0 }} />
                <Text className="text-[22px] text-black font-jakarta-bold">Tài khoản</Text>
            </View>

            {/* Ảnh đại diện, điểm uy tín, họ tên */}
            <View className="mt-5 items-center">
                <UserAvatar fullName={fullName} size={96} />

                {isLoadingRating ? (
                    <Text className="mt-1 text-sm text-[#666666] font-jakarta">Đang tải điểm uy tín...</Text>
                ) : ratingError ? (
                    <Text accessibilityRole="alert" className="mt-1 text-sm text-[#b42318] font-jakarta">
                        {ratingError}
                    </Text>
                ) : rating?.ratingCount ? (
                    <Text className="mt-1 text-sm font-jakarta-semibold text-[#d99a00]">
                        ★ {rating.ratingAvg.toFixed(1)}
                    </Text>
                ) : (
                    <Text className="mt-1 text-sm text-[#666666] font-jakarta">Điểm uy tín: Chưa có đánh giá</Text>
                )}
                <Text className="mt-2 text-lg text-black font-jakarta-semibold">
                    {fullName}
                </Text>
            </View>

            {/* Thông tin tài khoản */}
            <View className="mt-6">
                <AccountField
                    label="Số điện thoại"
                    value={savedPhone || "Chưa có số điện thoại"}
                    accessibilityLabel="Số điện thoại" />
                <AccountField
                    label="Email"
                    value={email || "Chưa có email"}
                    accessibilityLabel="Email" />

                {/* [SETTING KỸ THUẬT VIÊN] Chuyên môn là thông tin nghề nghiệp
                    chỉ xem. Kỹ thuật viên không được chỉnh trực tiếp; quản trị viên quản lý bên Admin Web. */}
                {isLoadingProfile ? (
                    <Text className="mt-2 text-sm text-[#666666] font-jakarta">Đang tải chuyên môn...</Text>
                ) : profileError ? (
                    <Text accessibilityRole="alert" className="mt-2 text-sm text-[#b42318] font-jakarta">
                        {profileError}
                    </Text>
                ) : profile ? (
                    <AccountField
                        label="Chuyên môn"
                        value={SPECIALTY_LABELS[profile.specialty]}
                        accessibilityLabel="Chuyên môn" />
                ) : (
                    <Text className="mt-2 text-sm text-[#666666] font-jakarta">
                        Chưa có hồ sơ nghề nghiệp. Vui lòng liên hệ quản trị viên.
                    </Text>
                )}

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

            {/* Đăng xuất */}
            <Pressable
                accessibilityRole="button"
                className="mb-5 mt-auto items-center rounded-lg border border-[#fecaca] bg-[#fff1f0] py-3"
                onPress={handleSignOut}>
                <Text className="text-[#b42318] font-jakarta-semibold">Đăng xuất</Text>
            </Pressable>
            <ProfileEditModal
                visible={isEditVisible}
                onClose={() => setIsEditVisible(false)}
                includeVehicles={false} />
        </KeyboardScrollView>
    );
};

export default Account;
