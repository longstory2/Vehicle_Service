import { useCallback, useEffect, useState } from "react";
import {
    Pressable,
    ScrollView,
    Text,
    TextInput,
    View,
} from "react-native";
import { Redirect, router, useFocusEffect } from "expo-router";
import { useAuth } from "../../../../context/AuthContext";
import BackButton from "../../../../components/BackButton";
import { normalizeVietnamPhoneNumber } from "../../../../utils/auth";
import { confirmAction, showAlert } from "../../../../utils/notify";
import ChangePasswordModal from "../../../../components/ChangePasswordModal";
import { apiRequest } from "../../../../utils/api";
import UserAvatar from "../../../../components/UserAvatar";

type TechnicianRating = {
    ratingAvg: number;
    ratingCount: number;
};

type TechnicianProfile = {
    specialty: "motorbike" | "car" | "both";
};

type AccountFieldProps = {
    label: string;
    value: string;
    onChangeText?: (value: string) => void;
    editable?: boolean;
    keyboardType?: "default" | "phone-pad" | "email-address";
    accessibilityLabel: string;
};

const AccountField = ({
    label,
    value,
    onChangeText,
    editable = false,
    keyboardType = "default",
    accessibilityLabel,
}: AccountFieldProps) => (
    <View className="mb-2">
        <Text className="mb-1 text-lg text-black">{label}</Text>
        <TextInput
            accessibilityLabel={accessibilityLabel}
            className="h-12 rounded-xl bg-neutral-100 px-3 text-base text-black"
            value={value}
            onChangeText={onChangeText}
            editable={editable}
            keyboardType={keyboardType}
            autoCapitalize="none"
            maxLength={16} />
    </View>
);

const SPECIALTY_LABELS: Record<TechnicianProfile["specialty"], string> = {
    motorbike: "Xe máy",
    car: "Ô tô",
    both: "Xe máy + Ô tô",
};

const Account = () => {
    const { isLoaded, isSignedIn, user, signOut, updateProfile } = useAuth();
    const [phoneNumber, setPhoneNumber] = useState("");
    const [isSaving, setIsSaving] = useState(false);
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

    useEffect(() => {
        setPhoneNumber(savedPhone);
    }, [savedPhone]);

    useFocusEffect(
        useCallback(() => {
            let isCurrent = true;

            // [SETTING KỸ THUẬT VIÊN] Chỉ tải chuyên môn/kỹ năng của tài khoản hiện tại.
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
            const updated = await updateProfile({ phone: phoneNumber });
            setPhoneNumber(updated.phone ?? "");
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
        <ScrollView className="flex-1 bg-white px-6" contentContainerStyle={{ paddingBottom: 20, paddingTop: 20 }}>
            <View className="h-12 flex-row items-center justify-center mt-10">
                <BackButton style={{ position: "absolute", left: 0 }} />
                <Text className="text-xl text-black">Tài khoản</Text>
            </View>

            <View className="mt-5 items-center">
                <UserAvatar fullName={fullName} size={96} />

                {isLoadingRating ? (
                    <Text className="mt-1 text-sm text-[#666666]">Đang tải điểm uy tín...</Text>
                ) : ratingError ? (
                    <Text accessibilityRole="alert" className="mt-1 text-sm text-[#b42318]">
                        {ratingError}
                    </Text>
                ) : rating?.ratingCount ? (
                    <Text className="mt-1 text-sm font-semibold text-[#d99a00]">
                        ★ {rating.ratingAvg.toFixed(1)}
                    </Text>
                ) : (
                    <Text className="mt-1 text-sm text-[#666666]">Điểm uy tín: Chưa có đánh giá</Text>
                )}
                <Text className="mt-2 text-lg text-black">
                    {fullName}
                </Text>
            </View>

            <View className="mt-6">
                <AccountField
                    label="Số điện thoại"
                    value={phoneNumber}
                    onChangeText={setPhoneNumber}
                    editable
                    keyboardType="phone-pad"
                    accessibilityLabel="Số điện thoại"
                />
                <AccountField
                    label="Email"
                    value={email || "Chưa có email"}
                    accessibilityLabel="Email"
                />

                {/* [SETTING KỸ THUẬT VIÊN] Chuyên môn là thông tin nghề nghiệp
                    chỉ xem. Kỹ thuật viên không được chỉnh trực tiếp; quản trị viên quản lý bên Admin Web. */}
                {isLoadingProfile ? (
                    <Text className="mt-2 text-sm text-[#666666]">Đang tải chuyên môn...</Text>
                ) : profileError ? (
                    <Text accessibilityRole="alert" className="mt-2 text-sm text-[#b42318]">
                        {profileError}
                    </Text>
                ) : profile ? (
                    <AccountField
                        label="Chuyên môn"
                        value={SPECIALTY_LABELS[profile.specialty]}
                        accessibilityLabel="Chuyên môn"
                    />
                ) : (
                    <Text className="mt-2 text-sm text-[#666666]">
                        Chưa có hồ sơ nghề nghiệp. Vui lòng liên hệ quản trị viên.
                    </Text>
                )}

                <ChangePasswordModal />
                {hasPhoneChanges && (
                    <Pressable
                        accessibilityRole="button"
                        className={`mt-2 items-center rounded-lg bg-neutral-100 py-3 ${isSaving ? "opacity-50" : ""}`}
                        disabled={isSaving}
                        onPress={handleSavePhone}
                    >
                        <Text className="text-black">
                            {isSaving ? "Đang lưu..." : "Lưu thay đổi"}
                        </Text>
                    </Pressable>
                )}
            </View>

            <Pressable
                accessibilityRole="button"
                className="mb-5 mt-8 items-center rounded-lg bg-neutral-100 py-3"
                onPress={handleSignOut}>
                <Text className="text-black">Đăng xuất</Text>
            </Pressable>
        </ScrollView>
    );
};

export default Account;
