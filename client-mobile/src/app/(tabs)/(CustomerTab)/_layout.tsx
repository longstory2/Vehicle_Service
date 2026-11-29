import { Stack, Tabs } from "expo-router";

const TabLayout = () => (
    <Stack
        screenOptions={{
            headerShown: false,
        }}
    >
        <Stack.Screen
            name="home"
            options={{
                title: "Trang chủ",
            }}
        />
        <Stack.Screen
            name="service"
            options={{
                title: "Dịch vụ",
            }}
        />
        <Stack.Screen
            name="history"
            options={{
                title: "Lịch sử",
            }}
        />
        <Stack.Screen
            name="account"
            options={{
                title: "Tài khoản",
            }}
        />

        <Stack.Screen
            name="book"
            options={{
                title: "Đơn đặt",
            }}
        />
        <Stack.Screen
            name="bill"
            options={{
                title: "Hóa đơn",
            }}
        />
    </Stack>
);

export default TabLayout;
