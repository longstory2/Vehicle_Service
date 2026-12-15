# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Ghi chú tính năng đặt dịch vụ

- Các trường chọn trong biểu mẫu đặt dịch vụ dùng biểu tượng mũi tên xuống khi đóng và mũi tên lên khi đang mở.
- Chạm vào trường để mở hoặc đóng danh sách; chọn một mục sẽ cập nhật giá trị và đóng danh sách.
- Lựa chọn dịch vụ và phụ tùng được lọc theo loại xe đã chọn; dịch vụ hiển thị giá và thời gian dự kiến, phụ tùng hiển thị giá sau khi chọn.

## Ghi chú thay đổi avatar

- Thêm `components/UserAvatar.tsx`: avatar tròn hiển thị chữ cái đầu tên và họ; chữ dùng `rgba(0, 0, 0, 0.87)` theo màu chữ trên thanh quản trị Admin Web, nền xanh-xám `#e2e8f0`.
- Thay ảnh avatar cũ bằng component dùng chung tại `src/app/(tabs)/(CustomerTab)/home.tsx` (44 px), `src/app/(tabs)/(CustomerTab)/account.tsx` (96 px) và `src/app/(tabs)/(MechanicTab)/setting.tsx` (96 px).
- Đoạn xử lý tên thành chữ viết tắt trong `UserAvatar.tsx`:

  ```ts
  const nameParts = fullName.trim().split(/\s+/).filter(Boolean);
  const initials = nameParts.length > 1
      ? `${nameParts[0][0]}${nameParts[nameParts.length - 1][0]}`.toLocaleUpperCase("vi-VN")
      : nameParts[0]?.[0]?.toLocaleUpperCase("vi-VN") ?? "?";
  ```

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **src/app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **example** directory and create a blank **src/app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
