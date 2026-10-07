import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { EVIDENCE_KINDS, EvidenceKind } from './claim.types';

/** Body for `POST /v1/partner/claims`. */
export class CreateClaimDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  place_id!: string;
}

/** Body for `POST /v1/partner/claims/:id/submit`. */
export class SubmitClaimDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  consent_at!: string;
}

/**
 * Non-file part of `POST /v1/partner/claims/:id/evidence` (API_CONTRACT §3B).
 *
 * The route is `multipart/form-data`; `class-validator` validates the text field while
 * `FileInterceptor` buffers the binary part. The file's own type is never trusted — the service
 * re-derives it from the magic bytes.
 */
export class AttachEvidenceDto {
  @IsIn(EVIDENCE_KINDS)
  kind!: EvidenceKind;
}
