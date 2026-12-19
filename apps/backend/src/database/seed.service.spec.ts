import { SeedService } from './seed.service';

describe('SeedService', () => {
  const makeRepository = () => ({
    create: jest.fn((value) => value),
    save: jest.fn(async (value) => value),
    delete: jest.fn(async () => undefined),
    count: jest.fn(async () => 0),
  });

  const makeService = () => {
    const repositories = Array.from({ length: 8 }, makeRepository);
    const service = new SeedService(...(repositories as any));
    return { service, repositories };
  };

  it('clears dependent seed data before parent records', async () => {
    const { service, repositories } = makeService();

    await (service as any).cleanup();

    const deletionOrder = repositories.map(
      (repository) => repository.delete.mock.invocationCallOrder[0]
    );
    expect(deletionOrder.every((order) => order !== undefined)).toBe(true);
    expect(deletionOrder).toEqual([...deletionOrder].sort((left, right) => left - right));
  });

  it('uses defaults when optional seed flags are omitted', async () => {
    const { service } = makeService();
    const users = { students: [], instructors: [], curators: [], admin: {} };
    const seedUsers = jest.spyOn(service as any, 'seedUsers').mockResolvedValue(users);
    jest.spyOn(service as any, 'cleanup').mockResolvedValue(undefined);
    jest.spyOn(service as any, 'seedCourses').mockResolvedValue([]);
    jest
      .spyOn(service as any, 'seedModulesAndLessons')
      .mockResolvedValue({ modules: [], lessons: [] });
    jest.spyOn(service as any, 'seedEnrollments').mockResolvedValue([]);
    jest.spyOn(service as any, 'seedProgress').mockResolvedValue(undefined);
    jest.spyOn(service as any, 'seedNotifications').mockResolvedValue(undefined);
    const reviews = jest.spyOn(service as any, 'seedReviews').mockResolvedValue(undefined);
    const tips = jest.spyOn(service as any, 'seedSampleTransactions').mockResolvedValue(undefined);
    jest.spyOn(service as any, 'logSummary').mockResolvedValue(undefined);

    await service.seed();

    expect(seedUsers).toHaveBeenCalledWith(10);
    expect(reviews).not.toHaveBeenCalled();
    expect(tips).not.toHaveBeenCalled();
  });
});
