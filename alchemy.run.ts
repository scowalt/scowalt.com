import * as Cloudflare from '@alchemy.run/cloudflare';
import * as Alchemy from 'alchemy';
import { Stage } from 'alchemy/Stage';
import * as Effect from 'effect/Effect';
import { r2State } from './alchemy/r2-state.ts';

const production = { name: 'scowalt-com' };

export default Alchemy.Stack(
  'scowalt-com',
  {
    providers: Cloudflare.providers(),
    state: r2State('alchemy-state-scowalt-com'),
  },
  Effect.gen(function* () {
    const stage = yield* Stage;
    const site = yield* Cloudflare.Worker('Site', {
      compatibility: { date: '2025-10-14' },
      assets: { directory: 'dist', notFoundHandling: '404-page' },
      workersDev: true,
      observability: { enabled: false },
      ...(stage === 'prod' ? production : {}),
    });
    return { url: site.url };
  })
);
