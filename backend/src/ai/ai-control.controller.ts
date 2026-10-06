import { Body, Controller, Get, Param, ParseIntPipe, Post } from '@nestjs/common';
import { AiControlService } from './ai-control.service';
import { PlaygroundRequest } from './control.types';

@Controller('ai/control')
export class AiControlController {
  constructor(private readonly control: AiControlService) {}

  @Get()
  async snapshot() {
    return { data: await this.control.snapshotPersisted() };
  }

  @Post('prompts/:key/:version/activate')
  async activate(@Param('key') key: string, @Param('version', ParseIntPipe) version: number) {
    return { data: await this.control.activatePromptPersisted(key, version) };
  }

  @Post('playground')
  async playground(@Body() body: PlaygroundRequest) {
    return { data: await this.control.runPlaygroundPersisted(body) };
  }
}
