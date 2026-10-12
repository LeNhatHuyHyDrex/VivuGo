import { IsArray, IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

/** Body for submitting/editing a post. Deep validation + sanitising lives in `news.content.ts`. */
export class NewsArticleDto {
  @IsOptional() @IsString() @MaxLength(400) title?: string;
  @IsOptional() @IsString() @MaxLength(1000) excerpt?: string;
  @IsOptional() @IsString() @MaxLength(40000) content?: string;
  @IsOptional() @IsString() @MaxLength(2100) image?: string;
  @IsOptional() @IsString() @MaxLength(200) category?: string;
  @IsOptional() @IsString() @MaxLength(300) destination?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) attachedTripIds?: string[];
  @IsOptional() @IsString() @MaxLength(64) accommodationId?: string;
  @IsOptional() @IsString() @MaxLength(64) restaurantId?: string;
}

export class EditorialArticleDto extends NewsArticleDto {
  @IsOptional() @IsBoolean() isFeatured?: boolean;
}

export class NewsReasonDto {
  @IsOptional() @IsString() @MaxLength(2000) reason?: string;
}

export class NewsFeatureDto {
  @IsBoolean() featured!: boolean;
}
