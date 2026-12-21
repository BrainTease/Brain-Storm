import { ContractEventDispatcher } from './event-handlers/contract-event.dispatcher';

describe('Stellar event ingestion idempotency (#1643)', () => {
  it('processes a replayed event only once', async () => {
    const dispatcher = new ContractEventDispatcher();
    const handler = {
      canHandle: jest.fn().mockReturnValue(true),
      handle: jest.fn().mockResolvedValue(undefined),
    };
    dispatcher.register(handler);
    const event = {
      id: 'ledger-42-event-7',
      topic: [
        { value: { toString: () => 'analytics' } },
        { value: { toString: () => 'completed' } },
      ],
    } as any;

    await dispatcher.dispatch(event);
    await dispatcher.dispatch(event);

    expect(handler.handle).toHaveBeenCalledTimes(1);
  });
});
