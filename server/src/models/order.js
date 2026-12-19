import mongoose from "mongoose";
import { emitOrderChanged } from "../services/realtime.js";
const orderSchema = new mongoose.Schema(
    {
        customerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        // Chỉ được gán khi một kỹ thuật viên nhận đơn.
        technicianId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
        customerSelectedTechnician: {
            type: Boolean,
            default: false,
        },
        candidateTechnicians: [
            {
                _id: false,
                technicianId: {
                    type: mongoose.Schema.Types.ObjectId,
                    ref: "User",
                    required: true,
                },
                fullName: { type: String, required: true },
                distanceKm: { type: Number, required: true },
                ratingAvg: { type: Number, default: null },
                ratingCount: { type: Number, default: 0 },
                score: { type: Number, required: true },
            },
        ],
        serviceDetails: {
            category: { type: String, default: "" },
            serviceName: { type: String, default: "" },
            sparePart: { type: String, default: "" },
            vehicleType: { type: String, default: "" },
            vehicleMake: { type: String, default: "" },
            plate: { type: String, default: "" },
            mileage: { type: String, default: "" },
            description: { type: String, default: "" },
        },
        address: {
            type: String,
            required: true,
            trim: true,
        },
        location: {
            latitude: { type: Number, required: true },
            longitude: { type: Number, required: true },
        },
        technicianLocation: {
            latitude: { type: Number },
            longitude: { type: Number },
            updatedAt: { type: Date },
        },
        estimatedPrice: {
            type: Number,
            min: 0,
            default: 0,
        },
        additionalParts: [
            {
                _id: false,
                name: { type: String, required: true, trim: true },
                quantity: { type: Number, min: 1, required: true },
                unitPrice: { type: Number, min: 0, required: true },
            },
        ],
        partsProposal: {
            name: { type: String, trim: true, default: "" },
            quantity: { type: Number, min: 1, default: 1 },
            unitPrice: { type: Number, min: 0, default: 0 },
            response: {
                type: String,
                enum: ["PENDING", "ACCEPTED", "REJECTED"],
                default: null,
            },
        },
        totalPrice: {
            type: Number,
            min: 0,
            default: 0,
        },
        completedAt: {
            type: Date,
            default: null,
        },
        customerRating: {
            score: { type: Number, min: 1, max: 5, default: null },
            comment: { type: String, default: "" },
            // Admin ẩn đánh giá vi phạm: không tính vào điểm trung bình, không dùng khi ghép cặp
            hidden: { type: Boolean, default: false },
        },
        technicianRating: {
            score: { type: Number, min: 1, max: 5, default: null },
            comment: { type: String, default: "" },
            // Admin ẩn nhận xét vi phạm của kỹ thuật viên về khách
            hidden: { type: Boolean, default: false },
        },
        paymentMethod: {
            type: String,
            enum: ["cash", "momo", "vnpay"],
            default: "cash",
        },
        cashPaymentConfirmedAt: {
            type: Date,
            default: null,
        },
                // Giao dịch thanh toán trực tuyến (VNPay) gần nhất của đơn
        onlinePayment: {
            txnRef: { type: String, default: null, index: true }, // mã giao dịch gửi sang VNPay
            amount: { type: Number, default: null }, // số tiền (VND) lúc tạo giao dịch
            transactionNo: { type: String, default: null }, // mã giao dịch phía VNPay
            bankCode: { type: String, default: null }, // ngân hàng khách dùng
            responseCode: { type: String, default: null }, // "00" = thành công
            paidAt: { type: Date, default: null }, // null = chưa thanh toán
        },
        status: {
            type: String,
            enum: [
                "PENDING",
                "ACCEPTED",
                "ARRIVED",
                "INSPECTING",
                "AWAITING_PARTS_APPROVAL",
                "REPAIRING",
                "COMPLETED",
                "CANCELLED",
            ],
            default: "PENDING",
        },
        offers: [
            {
                _id: false,
                technicianId: {
                    type: mongoose.Schema.Types.ObjectId,
                    ref: "User",
                    required: true,
                },
                offeredAt: {
                    type: Date,
                    required: true,
                },
                // Hạn chót phản hồi = offeredAt + thời gian chờ đang cấu hình lúc gửi lời mời
                // (null với lượt mời cũ → server tính offeredAt + 60 giây)
                expiresAt: {
                    type: Date,
                    default: null,
                },
                response: {
                    type: String,
                    enum: ["PENDING", "ACCEPTED", "REJECTED", "EXPIRED"],
                    default: "PENDING",
                },
            },
        ],
        acceptedAt: {
            type: Date,
            default: null,
        },
    },
    {
        timestamps: true,
        // Ma hien thi dung chung tren mobile/admin; _id day du van duoc giu cho API.
        toJSON: { virtuals: true },
        toObject: { virtuals: true },
    }
);

orderSchema.virtual("displayId").get(function () {
    return `#${String(this._id).slice(-6).toUpperCase()}`;
});

// Mỗi khi một đơn được tạo hoặc sửa → báo thời gian thực cho người liên quan
// Bắt được: Order.create(), order.save(), Order.findOneAndUpdate()
// Phải đặt TRƯỚC mongoose.model(): hook thêm sau khi tạo model sẽ không chạy
orderSchema.post("save", (doc) => emitOrderChanged(doc));
orderSchema.post("findOneAndUpdate", (doc) => {
  if (doc) emitOrderChanged(doc); // doc = null khi không có đơn nào khớp điều kiện
});

const Order = mongoose.model("Order", orderSchema);

export default Order;