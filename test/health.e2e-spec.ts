import { HttpBorderTestApi } from './support/testing-api/http/http-border.test-api.js';

describe('HTTP entry points', () => {
  it('should_return_ok_status_when_health_is_requested', async () => {
    const border = new HttpBorderTestApi();

    await border.whenAskingForTheHealth();

    border.thenTheHealthIsOk();
  });
});
