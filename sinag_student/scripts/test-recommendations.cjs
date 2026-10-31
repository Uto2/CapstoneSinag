const assert = require('node:assert/strict');
const path = require('node:path');
const { harness, text, all, deferred, settle } = require('./test-performance-screens.cjs');
const file = path.resolve(__dirname, '../src/components/RecommendationCard.tsx');
function create(response) {
  let focus; const destinations = [];
  const screen = harness(file, {
    '../lib/api': { readGet: () => response.promise },
    '../../../sinag_shared/useReadRefresh': { useReadRefresh: callback => { focus = callback; } },
    'expo-router': { useRouter: () => ({ push: target => destinations.push(target) }) },
  });
  return { screen, focus: () => focus(), destinations };
}
async function main() {
  const pending = deferred(); const { screen, focus, destinations } = create(pending);
  assert.match(text(screen.render()), /Checking/);
  const leave = focus();
  pending.resolve({ data: { primary: { skill_name: 'Fractions', action: 'take_fresh_assessment',
    module_id: 'approved-module', reason: 'Fresh evidence available.' } } });
  await settle();
  const tree = screen.render(); assert.match(text(tree), /Fractions/);
  all(tree).find(node => node.type === 'Pressable').props.onPress();
  assert.equal(destinations[0].params.moduleId, 'approved-module');
  leave();
  const late = deferred(); const inactive = create(late);
  inactive.screen.render(); const blur = inactive.focus(); blur();
  const before = inactive.screen.updates();
  late.resolve({ data: { primary: { skill_name: 'Old account' } } }); await settle();
  assert.equal(inactive.screen.updates(), before);
  const failed = deferred(); const failure = create(failed);
  failure.screen.render(); failure.focus(); failed.reject(new Error('Offline')); await settle();
  assert.match(text(failure.screen.render()), /unavailable/);
  assert.doesNotMatch(text(failure.screen.render()), /No next activity/);
  const empty = deferred(); const noAction = create(empty);
  noAction.screen.render(); noAction.focus(); empty.resolve({ data: { primary: null } }); await settle();
  assert.match(text(noAction.screen.render()), /No next activity/);
  console.log('Recommendation UI passed: pending, destination, empty, failure and late-response isolation.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
