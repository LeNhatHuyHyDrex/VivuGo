import { Body, Controller, Get, Param, Post, ServiceUnavailableException } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators';
import { AiControlService } from './ai-control.service';
import { AiFeatureKey } from './ai-features';
import { AiToolService } from './ai-tool.service';
import { ChatService } from './chat.service';
import { PlannerService } from './planner.service';
import { AiToolName, PlannerRequest } from './ai.types';

/** Web-facing plan tools that the admin can switch off from the AI hub. */
const GATED_TOOLS = new Set<string>(['plan.review_budget', 'plan.suggest_replacements', 'plan.estimate_price']);

@Controller('ai')
export class AiController {
  constructor(
    private readonly tools: AiToolService,
    private readonly planner: PlannerService,
    private readonly chatService: ChatService,
    private readonly control: AiControlService
  ) {}

  @Post('tools/:tool') async tool(
    @Param('tool') tool: string,
    @Body() input: Record<string, unknown>,
    @CurrentUser() user: AuthenticatedUser | null
  ) {
    if (GATED_TOOLS.has(tool) && !(await this.control.isFeatureEnabled(tool as AiFeatureKey))) {
      throw new ServiceUnavailableException('Tính năng này đang được quản trị viên tạm tắt.');
    }
    const result = await this.tools.execute(tool as AiToolName, input, user?.id ?? 'ai-planner');
    if (tool === 'plan.review_budget' && result.data && typeof result.data === 'object') {
      const aiAdvice = await this.budgetAdvice(result.data as Record<string, unknown>, user?.id);
      if (aiAdvice.length > 0) (result.data as Record<string, unknown>).aiAdvice = aiAdvice;
    }
    return { data: result };
  }

  @Post('planner/generate') async generate(
    @Body() body: PlannerRequest,
    @CurrentUser() user: AuthenticatedUser | null
  ) {
    // The global OptionalAuthGuard attaches the caller when a bearer token is present;
    // anonymous callers still get a plan, but `ai_runs` requires an actor id.
    return { data: await this.planner.generate(body, user?.id) };
  }

  @Get('planner/traces') async traces(@CurrentUser() user: AuthenticatedUser | null) {
    return { data: await this.planner.tracesListPersisted(user?.id) };
  }

  @Post('chat') async chat(
    @Body() body: { message?: string; history?: Array<{ role: string; content: string }> },
    @CurrentUser() user: AuthenticatedUser | null
  ) {
    const history = Array.isArray(body.history)
      ? body.history
          .filter((m) => m && (m.role === 'user' || m.role === 'assistant'))
          .map((m) => ({ role: m.role as 'user' | 'assistant', content: String(m.content ?? '') }))
      : [];
    const reply = await this.chatService.chat(String(body.message ?? ''), history, { userId: user?.id });
    // Call metadata is for the admin playground only.
    const { meta: _meta, ...publicReply } = reply;
    return { data: publicReply };
  }

  /**
   * Optional model-written advice for the budget review. The model only sees the numbers the
   * rules already computed, and its lines are shown next to (never instead of) the rule advice.
   */
  private async budgetAdvice(data: Record<string, unknown>, userId?: string): Promise<string[]> {
    const b = (data.breakdown ?? {}) as Record<string, number>;
    const facts = [
      `Tổng ước tính: ${data.totalMinor} VND (dự phòng ${data.contingencyPct}% → ${data.withBufferMinor} VND)`,
      `Ngân sách: ${data.budgetMinor} VND${data.overBudget ? ' (VƯỢT)' : ''}`,
      `Lưu trú ${b.accommodationMinor} VND (${b.accommodationPct}%), ăn uống ${b.foodMinor} VND (${b.foodPct}%), hoạt động ${b.activitiesMinor} VND (${b.activitiesPct}%)`,
      `Độ chính xác giá: ${data.accuracyPct}% (${data.unknownCount} mục chưa có giá)`,
    ].join('\n');
    const result = await this.control.callFeature('plan.review_budget', {
      user: facts,
      inputPreview: `Ngân sách ${data.budgetMinor}đ · tổng ${data.withBufferMinor}đ`,
      userId,
    });
    if (!result.ok || !result.text) return [];
    return result.text
      .split('\n')
      .map((line) => line.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter((line) => line.length > 5)
      .slice(0, 3)
      .map((line) => line.slice(0, 240));
  }
}
