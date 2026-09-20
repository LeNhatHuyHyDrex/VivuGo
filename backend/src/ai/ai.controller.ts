import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { AiToolService } from './ai-tool.service';
import { PlannerService } from './planner.service';
import { AiToolName, PlannerRequest } from './ai.types';

@Controller('ai')
export class AiController {
  constructor(private readonly tools: AiToolService, private readonly planner: PlannerService) {}
  @Post('tools/:tool') tool(@Param('tool') tool: string, @Body() input: Record<string, unknown>) { return { data: this.tools.execute(tool as AiToolName, input) }; }
  @Post('planner/generate') async generate(@Body() body: PlannerRequest) { return { data: await this.planner.generate(body) }; }
  @Get('planner/traces') traces() { return { data: this.planner.tracesList() }; }
}
