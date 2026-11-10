import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

/** Query for `GET /v1/me/notifications` (API_CONTRACT §2.1). */
export class ListNotificationsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;

  /** Opaque keyset cursor returned as `meta.next_cursor` by the previous page. */
  @IsOptional()
  @IsString()
  @MaxLength(512)
  cursor?: string;

  /** Accepts `true`/`false` from the query string as well as a real boolean. */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  unread_only?: boolean;
}

/** Body for `POST /v1/me/push-tokens`: the FCM registration token of the current device. */
export class RegisterPushTokenDto {
  @IsString()
  @MinLength(20)
  @MaxLength(4096)
  token!: string;

  @IsIn(['android', 'ios', 'web'])
  platform!: 'android' | 'ios' | 'web';

  @IsOptional()
  @IsString()
  @MaxLength(200)
  device_id?: string;
}
