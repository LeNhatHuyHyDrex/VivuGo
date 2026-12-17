import { IsIn, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { BANKS } from './vietqr';

export class PayoutAccountDto {
  @IsIn(BANKS.map((bank) => bank.bin), { message: 'Ngân hàng không có trong danh sách.' })
  bankBin!: string;

  @Matches(/^[0-9A-Za-z]{6,19}$/, { message: 'Số tài khoản gồm 6–19 chữ số hoặc chữ, không có dấu cách.' })
  accountNumber!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(60)
  accountHolder!: string;

  @IsOptional()
  @Matches(/^$|^https:\/\/res\.cloudinary\.com\/\S{1,400}$/, { message: 'Ảnh QR phải được tải lên qua VivuGo.' })
  qrImageUrl?: string;
}

export class PayoutPaidDto {
  @IsString()
  @MinLength(3, { message: 'Nhập mã giao dịch ngân hàng (ít nhất 3 ký tự).' })
  @MaxLength(100)
  transferRef!: string;
}

export class PayoutRejectDto {
  @IsString()
  @MinLength(5, { message: 'Nêu lý do từ chối (ít nhất 5 ký tự).' })
  @MaxLength(300)
  reason!: string;
}

export class CommissionDto {
  @IsNumber()
  @Min(0)
  @Max(50)
  percent!: number;
}
