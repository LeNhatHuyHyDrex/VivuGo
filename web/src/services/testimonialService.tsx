import type { AxiosResponse } from "axios";
import instance from "../utils/AxiosCustomize";
import { type BackendResponse } from "../types/backend";

// --- Interfaces ---
export interface TestimonialItem {
  id: string;
  name: string;
  role: string;
  initial: string;
  color: string;
  text: string;
  delay: string;
  avatarUrl?: string;
  nameService?: string;
  provinceName?: string;
}

export interface BackendReview {
  id: number;
  userId: number;
  userName?: string;
  userImage?: string;
  hotelId: number | null;
  restaurantId: number | null;
  attractionId: number | null;
  type: "HOTEL" | "RESTAURANT" | "ATTRACTION";
  rating: number;
  comment: string;
  isVerified: boolean;
  createdAt: string;
  updatedAt: string;
  images: string[];
  nameService?: string;
  provinceName?: string;
}

export interface PaginatedData<T> {
  content: T[];
  page: {
    size: number;
    number: number;
    totalElements: number;
    totalPages: number;
  };
}

const COLORS = ["bgBlue", "bgGreen", "bgPurple", "bgOrange", "bgRed"];

const getInitials = (name: string) => {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
};

const mapBackendToTestimonial = (
  review: BackendReview,
  index: number,
): TestimonialItem => {
  const name = review.userName || "Khách hàng";
  const role =
    review.type === "HOTEL"
      ? "Khách lưu trú"
      : review.type === "RESTAURANT"
        ? "Thực khách"
        : "Khách tham quan";

  return {
    id: review.id.toString(),
    name: name,
    role: role,
    initial: name ? getInitials(name) : "U",
    color: COLORS[index % COLORS.length],
    text: review.comment || "Không có nội dung đánh giá",
    delay: ((index % 3) * 200 + 100).toString(),
    avatarUrl: review.userImage,
    nameService: review.nameService,
    provinceName: review.provinceName,
  };
};

/**
 * Lấy danh sách đánh giá khách hàng từ API catalog (fallback đến dữ liệu tĩnh)
 * Backend hiện tại chưa có /reviews endpoint, nên dùng catalog items có reviews
 */
export const getTestimonials = async (): Promise<
  AxiosResponse<BackendResponse<PaginatedData<TestimonialItem>>>
> => {
  try {
    // Thử gọi catalog API để lấy items có review
    const response = await instance.get<BackendResponse<any>>(
      `/catalog/items?limit=20`,
    );

    const rawData = response.data.data;
    let mappedContent: TestimonialItem[] = [];

    if (rawData && Array.isArray(rawData)) {
      // Lọc các items có review
      const itemsWithReviews = rawData.filter((item: any) =>
        item.reviewSummary && item.reviewSummary.count > 0
      );

      mappedContent = itemsWithReviews.slice(0, 6).map((item: any, index) => {
        const reviewCount = item.reviewSummary?.count || 0;
        const avgRating = item.reviewSummary?.avg || 0;

        return {
          id: item.id || `catalog-${index}`,
          name: item.name || `Khách hàng`,
          role: item.type === 'ACCOMMODATION' ? 'Khách lưu trú' :
                item.type === 'RESTAURANT' ? 'Thực khách' : 'Khách tham quan',
          initial: getInitials(item.name || 'Khách hàng'),
          color: COLORS[index % COLORS.length],
          text: `Địa điểm tuyệt vời với ${reviewCount} đánh giá, xếp hạng ${avgRating}/5`,
          delay: ((index % 3) * 200 + 100).toString(),
          avatarUrl: undefined,
          nameService: item.name,
          provinceName: item.location?.city || item.location?.addressLine,
        };
      });
    }

    return {
      ...response,
      data: {
        ...response.data,
        data: {
          content: mappedContent,
          count: mappedContent.length,
        },
      },
    } as AxiosResponse<BackendResponse<PaginatedData<TestimonialItem>>>;
  } catch (error) {
    // Nếu API lỗi, trả về dữ liệu tĩnh
    console.warn('Using fallback testimonials data');
    const fallbackData: TestimonialItem[] = [
      {
        id: "1",
        name: "Nguyễn Hoàng Anh",
        role: "Khách tham quan",
        initial: "HA",
        color: "bgBlue",
        text: "Ứng dụng tuyệt vời, giúp tôi lên lịch trình dễ dàng hơn bao giờ hết. Các địa điểm gợi ý rất sát với sở thích của tôi.",
        delay: "100",
        nameService: "Cầu Vàng",
        provinceName: "Đà Nẵng"
      },
      {
        id: "2",
        name: "Trần Ngọc Diệp",
        role: "Khách lưu trú",
        initial: "ND",
        color: "bgGreen",
        text: "Rất ấn tượng với tính năng AI tự động tạo lịch trình. Khách sạn và nhà hàng được đề xuất rất phù hợp với ngân sách.",
        delay: "300",
        nameService: "Khách sạn Mường Thanh",
        provinceName: "Thừa Thiên Huế"
      },
      {
        id: "3",
        name: "Lê Minh Tuấn",
        role: "Thực khách",
        initial: "MT",
        color: "bgPurple",
        text: "Giao diện đẹp mắt, dễ sử dụng. Thông tin về các nhà hàng rất chi tiết và đánh giá chính xác.",
        delay: "500",
        nameService: "Nhà hàng Mộc",
        provinceName: "Quảng Nam"
      },
      {
        id: "4",
        name: "Phạm Phương Thảo",
        role: "Khách tham quan",
        initial: "PT",
        color: "bgOrange",
        text: "Tôi đã có một chuyến du lịch hoàn hảo nhờ TravelAI. Cảm ơn đội ngũ phát triển đã tạo ra một sản phẩm hữu ích.",
        delay: "100",
        nameService: "Bà Nà Hills",
        provinceName: "Đà Nẵng"
      },
      {
        id: "5",
        name: "Hoàng Quốc Việt",
        role: "Khách lưu trú",
        initial: "QV",
        color: "bgRed",
        text: "Ứng dụng rất mượt mà, không bị giật lag. Tìm kiếm và đặt phòng khách sạn diễn ra nhanh chóng, tiện lợi.",
        delay: "300",
        nameService: "Resort Nam Hải",
        provinceName: "Quảng Nam"
      },
      {
        id: "6",
        name: "Đặng Thu Hương",
        role: "Thực khách",
        initial: "TH",
        color: "bgBlue",
        text: "Mình rất thích phần review địa điểm, rất chân thực và có ích. Nhờ vậy mà mình đã tìm được nhiều quán ăn ngon.",
        delay: "500",
        nameService: "Cơm Niêu",
        provinceName: "Đà Nẵng"
      }
    ];

    return {
      data: {
        status: 200,
        message: 'OK',
        data: {
          content: fallbackData,
          count: fallbackData.length,
        },
      },
    } as AxiosResponse<BackendResponse<PaginatedData<TestimonialItem>>>;
  }
};
