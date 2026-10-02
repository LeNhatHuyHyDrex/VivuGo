import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { AiToolService } from './ai-tool.service';
import { PlannerService } from './planner.service';
import { AiToolName, PlannerRequest } from './ai.types';

type PlannerWireRequest = Partial<PlannerRequest> & {
  start_date?: string;
  end_date?: string;
  budget_minor?: number;
};

@Controller('ai')
export class AiController {
  constructor(private readonly tools: AiToolService, private readonly planner: PlannerService) {}
  @Post('tools/:tool') tool(@Param('tool') tool: string, @Body() input: Record<string, unknown>) { return { data: this.tools.execute(tool as AiToolName, input) }; }
  @Post('planner/generate') async generate(@Body() body: PlannerWireRequest) { return { data: await this.planner.generate(this.normalizePlannerRequest(body)) }; }
  @Get('planner/traces') traces() { return { data: this.planner.tracesList() }; }

  private normalizePlannerRequest(body: PlannerWireRequest): PlannerRequest {
    return {
      destination: String(body.destination ?? ''),
      startDate: body.startDate ?? body.start_date ?? '',
      endDate: body.endDate ?? body.end_date ?? '',
      travelers: Number(body.travelers),
      budgetMinor: Number(body.budgetMinor ?? body.budget_minor),
      currency: body.currency ?? 'VND',
      preferences: Array.isArray(body.preferences) ? body.preferences.map(String) : [],
      transport: body.transport ?? 'CAR',
    };
  }
}
