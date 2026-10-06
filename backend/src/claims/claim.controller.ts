import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { ClaimService } from './claim.service';
import { AttachEvidenceDto, CreateClaimDto, SubmitClaimDto } from './claim.dto';
import { ClaimEvidence } from './claim.types';

/** Multipart file part buffered by `FileInterceptor` (memory storage). */
interface UploadedEvidenceFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

const EVIDENCE_FILE_FIELD = 'file';
/**
 * Hard transport cap for the multipart parser. The authoritative, configurable limit
 * (`UPLOAD_MAX_SIZE_MB`, default 10 MB) is enforced in `ClaimService.validateEvidence`; this ceiling
 * only stops an oversized body from being buffered into memory.
 */
const MAX_TRANSPORT_BYTES = 25 * 1024 * 1024;

/**
 * Partner claim workflow (PA-03…PA-06).
 *
 * The acting partner is resolved from the verified bearer token via `@CurrentUser`; the previous
 * `x-user-id` header (with a `demo-partner-user` fallback) is gone, per `docs/api/RBAC_MATRIX.md` §3.3.
 */
@ApiTags('partner-claims')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('partner/claims')
export class ClaimController {
  constructor(private readonly claimService: ClaimService) {}

  @Post()
  @RequirePermissions('claim.create.own')
  async create(@CurrentUser() user: AuthenticatedUser, @Body() body: CreateClaimDto) {
    return {
      data: await this.claimService.create({
        partnerUserId: user.id,
        placeId: body.place_id,
        placeProvider: 'GOOGLE_PLACES',
      }),
    };
  }

  @Get(':id')
  @RequirePermissions('claim.read.own')
  async get(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.claimService.get(id, user.id) };
  }

  /**
   * Private evidence upload (API_CONTRACT §3B, proxy upload).
   *
   * `multipart/form-data` with a `file` part and a `kind` text field. The bytes are validated
   * server-side (magic bytes, size, MIME/extension, count) before being registered as a private
   * `MediaAsset` + `ClaimEvidence`. Ownership is enforced by the service: another partner's claim
   * resolves to 404.
   */
  @Post(':id/evidence')
  @RequirePermissions('claim.evidence.manage.own')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor(EVIDENCE_FILE_FIELD, {
      limits: { fileSize: MAX_TRANSPORT_BYTES, files: 1, fields: 5 },
    })
  )
  async attachEvidence(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: AttachEvidenceDto,
    @UploadedFile() file?: UploadedEvidenceFile
  ) {
    if (!file?.buffer?.length)
      throw new BadRequestException(
        `A multipart "${EVIDENCE_FILE_FIELD}" evidence file is required.`
      );
    return {
      data: await this.claimService.addEvidence(id, user.id, {
        kind: body.kind,
        originalFilename: file.originalname,
        mimeType: file.mimetype as ClaimEvidence['mimeType'],
        sizeBytes: file.size,
        content: file.buffer,
      }),
    };
  }

  @Post(':id/submit')
  @RequirePermissions('claim.submit.own')
  async submit(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: SubmitClaimDto
  ) {
    return { data: await this.claimService.submit(id, user.id, body.consent_at) };
  }
}
