import { ValidationPipe } from '@nestjs/common';
import { CreateCourseDto } from './create-course.dto';

describe('Issue #1632 DTO validation pipe', () => {
  const pipe = new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  const metadata = { type: 'body', metatype: CreateCourseDto, data: '' } as const;

  it('rejects invalid course payload fields', async () => {
    await expect(
      pipe.transform({ title: 'x', description: 'short', durationHours: -1 }, metadata as any)
    ).rejects.toMatchObject({ status: 400 });
  });

  it('rejects unknown payload fields rather than silently accepting them', async () => {
    await expect(
      pipe.transform(
        { title: 'Stellar Basics', description: 'A useful course description', isAdmin: true },
        metadata as any
      )
    ).rejects.toMatchObject({ status: 400 });
  });
});
