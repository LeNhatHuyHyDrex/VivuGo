import { Test } from '@nestjs/testing';
import { AuthModule } from '../auth/auth.module';
import { FirebaseService } from '../auth/firebase.service';
import { DatabaseModule } from '../database/database.module';
import { PrismaService } from '../database/prisma.service';
import { AiControlService } from './ai-control.service';
import { AiModule } from './ai.module';
import { AiToolService } from './ai-tool.service';
import { PlannerService } from './planner.service';

describe('AI module wiring', () => {
  it('injects PrismaService so AI persistence is active, not silently in-memory', async () => {
    const systemSetting = {
      findUnique: jest.fn().mockResolvedValue(null),
      upsert: jest.fn().mockResolvedValue({ updatedAt: new Date('2026-09-20T00:00:00.000Z') }),
    };
    const moduleRef = await Test.createTestingModule({
      imports: [AuthModule, DatabaseModule, AiModule],
    })
      .overrideProvider(PrismaService)
      .useValue({ systemSetting })
      .overrideProvider(FirebaseService)
      .useValue({ verifyToken: jest.fn() })
      .compile();

    expect(moduleRef.get(AiToolService)).toBeInstanceOf(AiToolService);
    expect(moduleRef.get(PlannerService)).toBeInstanceOf(PlannerService);

    const control = moduleRef.get(AiControlService);
    await control.snapshotPersisted();
    expect(systemSetting.findUnique).toHaveBeenCalledWith({ where: { key: 'ai.control.config' } });

    await control.activatePromptPersisted('planner.system', 3);
    expect(systemSetting.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { key: 'ai.control.config' } })
    );

    await moduleRef.close();
  });
});
