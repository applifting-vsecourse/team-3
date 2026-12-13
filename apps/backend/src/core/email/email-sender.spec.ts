import { deliveryFailure } from './email-sender';

describe('deliveryFailure (#51, review #614)', () => {
  it("keeps nodemailer's code and SMTP status", () => {
    const error = Object.assign(new Error('Invalid login: 535 user@x.cz'), {
      code: 'EAUTH',
      responseCode: 535,
    });
    expect(deliveryFailure(error)).toEqual({ code: 'EAUTH', statusCode: 535 });
  });

  it('never a free text or the bare „Error“', () => {
    expect(deliveryFailure(new Error('to person@example.com'))).toEqual({
      code: null,
      statusCode: null,
    });
    expect(
      deliveryFailure({ code: 'Rejected person@example.com', statusCode: '5' }),
    ).toEqual({ code: null, statusCode: null });
    expect(deliveryFailure('boom')).toEqual({ code: null, statusCode: null });
  });
});
