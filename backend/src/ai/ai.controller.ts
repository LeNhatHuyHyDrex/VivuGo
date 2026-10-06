import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators';
import { AiToolService } from './ai-tool.service';
import { PlannerService } from './planner.service';
import { AiToolName, PlannerRequest } from './ai.types';

@Controller('ai')
export class AiController {
  constructor(
    private readonly tools: AiToolService,
    private readonly planner: PlannerService
  ) {}
  @Post('tools/:tool') async tool(
    @Param('tool') tool: string,
    @Body() input: Record<string, unknown>
  ) {
    return { data: await this.tools.execute(tool as AiToolName, input) };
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
}
