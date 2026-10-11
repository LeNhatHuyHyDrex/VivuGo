import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * Body for the admin claim review decisions.
 *
 * `reason` is optional here because it is only mandatory for reject / request-info; the claim
 * service enforces that per-decision rule so the API keeps one body contract for all three routes.
 */
export class ClaimDecisionDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reason?: string;
}

/** Body for `POST /v1/admin/payments/:id/reconcile`. The portal sends no body. */
export class PaymentReconcileDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reason?: string;
}

/**
 * Body for `POST /v1/admin/reviews/:id/moderate`.
 *
 * `note` is optional here because it is only mandatory for hide/remove; the review service
 * enforces that per-action rule so all three decisions share one body contract.
 */
export class ReviewModerationDto {
  @IsIn(['PUBLISH', 'HIDE', 'REMOVE'])
  action!: 'PUBLISH' | 'HIDE' | 'REMOVE';

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

/** Body for `POST /v1/admin/trips/:id/moderate`. */
export class TripModerationDto {
  @IsIn(['APPROVE', 'REJECT', 'HIDE'])
  action!: 'APPROVE' | 'REJECT' | 'HIDE';
}

/** Body for `POST /v1/admin/feedback/:id/moderate`. */
export class FeedbackModerationDto {
  @IsIn(['PUBLISH', 'HIDE'])
  action!: 'PUBLISH' | 'HIDE';

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}
