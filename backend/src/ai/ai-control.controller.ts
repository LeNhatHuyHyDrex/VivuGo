import { Body, Controller, Get, Param, ParseIntPipe, Post } from '@nestjs/common';
import { AiControlService } from './ai-control.service';
import { PlaygroundRequest } from './control.types';

@Controller('ai/control')
export class AiControlController {
  constructor(private readonly control: AiControlService) {}

  @Get()
  snapshot() { return { data: this.control.snapshot() }; }

  @Post('prompts/:key/:version/activate')
  activate(@Param('key') key: string, @Param('version', ParseIntPipe) version: number) { return { data: this.control.activatePrompt(key, version) }; }

  @Post('playground')
  playground(@Body() body: PlaygroundRequest) { return { data: this.control.runPlayground(body) }; }
}
