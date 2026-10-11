import { IsIn, IsInt, IsOptional, IsString, IsUrl, Matches, MaxLength, Min } from 'class-validator';
import { MediaOwnerType, MediaResourceType } from './media.types';

/** Body for `POST /v1/media/sign` (API_CONTRACT §3A). */
export class SignUploadDto {
  /**
   * Drives the server-chosen folder; the client never supplies an arbitrary path.
   * Defaults to the generic `vivugo/uploads` bucket.
   */
  @IsOptional()
  @IsIn(['AVATAR', 'TRIP', 'REVIEW', 'PLACE', 'ACCOMMODATION', 'RESTAURANT', 'UPLOAD'])
  owner_type?: MediaOwnerType;

  @IsOptional()
  @IsIn(['image', 'video', 'raw'])
  resource_type?: MediaResourceType;

  /** Optional Cloudinary public id; restricted to a safe slug so no path can be traversed. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Matches(/^[A-Za-z0-9_-]+$/)
  public_id?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)
  owner_id?: string;
}

export class ConfirmUploadDto {
  @IsIn(['AVATAR', 'TRIP', 'REVIEW', 'PLACE', 'ACCOMMODATION', 'RESTAURANT', 'UPLOAD'])
  owner_type!: MediaOwnerType;

  @IsString()
  @Matches(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)
  owner_id!: string;

  @IsString()
  @MaxLength(180)
  @Matches(/^[A-Za-z0-9_/-]+$/)
  public_id!: string;

  @IsUrl({ protocols: ['https'], require_protocol: true })
  secure_url!: string;

  @IsOptional()
  @IsIn(['image', 'video', 'raw'])
  resource_type?: MediaResourceType;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  format?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  width?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  height?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  bytes?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  sort_order?: number;
}

export class MediaDecisionDto {
  @IsIn(['APPROVED', 'REJECTED'])
  action!: 'APPROVED' | 'REJECTED';

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reason?: string;
}

export class MediaOrderDto {
  @IsInt()
  @Min(0)
  sort_order!: number;
}
