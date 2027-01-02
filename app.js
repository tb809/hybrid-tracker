/* Hybrid Tracker v2.1.84 — Phase 6 Weeks 1–3 — Terry Baggett
   Local-first: every tap is written to IndexedDB (db.js) + a localStorage mirror,
   queued in an outbox and synced to Supabase when configured (sync.js).
   Distances stored as km; always displayed as km · /km · mi · /mi. */
(function () {
  'use strict';
  const APP_VERSION = '2.1.84';

  function start(BOOT) {

  const STORAGE_KEY = 'hybrid-tracker-v1';
  const TODAY_ISO = '2026-10-15'; // box/user date context
  const REAL_TODAY = (() => {
    // Device-local calendar date (Terry's phone is America/Los_Angeles). Built from local
    // Date fields so it doesn't depend on locale formatting; LA via Intl as a fallback.
    try {
      const d = new Date();
      if (isNaN(d.getTime())) throw new Error('bad date');
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    } catch (_) {}
    try {
      return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
    } catch (_) {
      return TODAY_ISO;
    }
  })();

  // Calendar dates for the week
  const WEEK = [
    { id: 'sun', date: '2026-10-11', dow: 'Sun', short: '10/11', title: 'Full Body 1', subtitle: 'Squat Focused', type: 'strength', kpi: '3RM Back Squat' },
    { id: 'mon', date: '2026-10-12', dow: 'Mon', short: '10/12', title: 'Easy Conditioning', subtitle: 'Run or Row', type: 'conditioning' },
    { id: 'tue', date: '2026-10-13', dow: 'Tue', short: '10/13', title: 'Full Body 2', subtitle: 'Press Focused', type: 'strength', kpi: '3RM Strict Press' },
    { id: 'wed', date: '2026-10-14', dow: 'Wed', short: '10/14', title: 'Interval Conditioning', subtitle: '10-min TT / 2k Row', type: 'conditioning', kpi: '10min Max Distance' },
    { id: 'thu', date: '2026-10-15', dow: 'Thu', short: '10/15', title: 'Full Body 3', subtitle: 'Deadlift Focused', type: 'strength', kpi: '3RM Deadlift' },
    { id: 'fri', date: '2026-10-16', dow: 'Fri', short: '10/16', title: 'Tempo Conditioning', subtitle: '✓ Done 11/8 · Garmin 8.14 km · 55:42 · HR 145/160 · tempo 5 km @ 6:18/km avg, HR 148–155 (Z3) · G 25015230551', type: 'conditioning' },
    { id: 'sat', date: '2026-10-17', dow: 'Sat', short: '10/17', title: 'Rest', subtitle: 'Recovery day', type: 'rest' },
  ];

  // Phase 6 Week 2 (Mon Oct 19–Sun Oct 25, 2026; same order as Week 1 as executed, starting FB1 Mon). Session ids are prefixed w2_ so Week 1 logs (keyed by sun..sat) stay untouched.
  const WEEK2 = [
    { id: 'w2_mon', date: '2026-10-19', dow: 'Mon', short: '10/19', title: 'Full Body 1', subtitle: 'Squat Focused · done 10/19 · squat 4×6 @ 100 kg (confirmed Marchon history 11/23)', type: 'strength' },
    { id: 'w2_tue', date: '2026-10-20', dow: 'Tue', short: '10/20', title: 'Easy Conditioning', subtitle: 'Run or Row', type: 'conditioning' },
    { id: 'w2_wed', date: '2026-10-21', dow: 'Wed', short: '10/21', title: 'Full Body 2', subtitle: 'Press Focused', type: 'strength' },
    // 10/22 schedule change (tentative): Thu = rest (NYC conference) / FB3 optional; Interval moved to Fri. Ids unchanged so logs stay keyed.
    { id: 'w2_fri', date: '2026-10-22', dow: 'Thu', short: '10/22', title: 'Rest / Full Body 3', subtitle: 'Likely rest (conference) · FB3 Deadlift optional / usually skipped', type: 'strength' },
    { id: 'w2_thu', date: '2026-10-23', dow: 'Fri', short: '10/23', title: 'Interval Conditioning', subtitle: 'Race pace 8×2 min / 8×500m row · moved from Thu (tentative)', type: 'conditioning' },
    { id: 'w2_sat', date: '2026-10-24', dow: 'Sat', short: '10/24', title: 'Tempo Conditioning', subtitle: '✓ Done 11/8 · Garmin 8.14 km · 55:42 · HR 145/160 · tempo 5 km @ 6:18/km avg, HR 148–155 (Z3) · G 25015230551', type: 'conditioning' },
    { id: 'w2_sun', date: '2026-10-25', dow: 'Sun', short: '10/25', title: 'Rest', subtitle: 'Recovery day', type: 'rest' },
  ];
  // Phase 6 Week 3 (Mon Oct 26–Sun Nov 1, 2026). Ids prefixed w3_. Fri/Sun are placeholders until the app screenshots come in.
  const WEEK3 = [
    { id: 'w3_mon', date: '2026-10-26', dow: 'Mon', short: '10/26', title: 'Full Body 1', subtitle: 'Squat Focused · done 10/26 · squat 4×6 @ 100 kg', type: 'strength' },
    { id: 'w3_tue', date: '2026-10-27', dow: 'Tue', short: '10/27', title: 'Easy Conditioning', subtitle: 'Run 50 min progressive easy or Row 3×10 min @ 18/20/22 s/m', type: 'conditioning' },
    { id: 'w3_wed', date: '2026-10-28', dow: 'Wed', short: '10/28', title: 'Full Body 2', subtitle: 'Press Focused · done 10/28 (partial: A–C) · press/lunge loads pending', type: 'strength' },
    { id: 'w3_thu', date: '2026-10-29', dow: 'Thu', short: '10/29', title: 'Pace Assessment', subtitle: '✓ Done 10/29 · treadmill 6×400m (of 8) @ 7.6–7.7 mph · cool-down skipped', type: 'conditioning' },
    { id: 'w3_fri', date: '2026-10-30', dow: 'Fri', short: '10/30', title: 'Awaiting screenshots', subtitle: 'Session added once the app screenshot comes in', type: 'rest' },
    { id: 'w3_sat', date: '2026-10-31', dow: 'Sat', short: '10/31', title: 'Tempo Conditioning', subtitle: 'Planned (not done yet) · outdoor run · 10 min easy + 3×8 min tempo + 10 min easy', type: 'conditioning' },
    { id: 'w3_sun', date: '2026-11-01', dow: 'Sun', short: '11/01', title: 'Awaiting screenshots', subtitle: 'Session added once the app screenshot comes in', type: 'rest' },
  ];
  // Phase 6 Week 4 (Mon Nov 2–Sun Nov 8, 2026). Ids prefixed w4_. Tue–Sun are placeholders until the app screenshots come in.
  const WEEK4 = [
    { id: 'w4_mon', date: '2026-11-02', dow: 'Mon', short: '11/02', title: 'Full Body 1', subtitle: 'Squat Focused · ✓ Done 11/2 (all blocks) · squat 102.1 / 111.1 / 120.2 / 120.2 kg × 5 · hip thrust 3 × 12 @ 40.8 kg · Irving, TX gym', type: 'strength' },
    { id: 'w4_tue', date: '2026-11-03', dow: 'Tue', short: '11/03', title: 'Easy Conditioning', subtitle: '✓ Done 11/3 · treadmill Houston hotel · 6.64 km / 4.12 mi · 51:13 · HR 139/154 · G 24958648508', type: 'conditioning' },
    { id: 'w4_wed', date: '2026-11-04', dow: 'Wed', short: '11/04', title: 'Full Body 2', subtitle: 'Press Focused · done 11/4 (partial) · 41:40 · HR 88/132 · Houston downtown · G 24970365391', type: 'strength' },
    { id: 'w4_thu', date: '2026-11-05', dow: 'Thu', short: '11/05', title: 'Awaiting screenshots', subtitle: 'Session added once the app screenshot comes in', type: 'rest' },
    { id: 'w4_fri', date: '2026-11-06', dow: 'Fri', short: '11/06', title: 'Interval Conditioning', subtitle: '✓ Done 11/6 (partial: WU+2/4) · Garmin 4.17 km / 32:29 · HR 159/200 · Terry 2.95 mi @ 7.6/7.7/7.8 · G 24988351388', type: 'conditioning' },
    { id: 'w4_sat', date: '2026-11-07', dow: 'Sat', short: '11/07', title: 'No session (wedding)', subtitle: 'Wedding day · Mexico (Punta de Mita) · nothing logged', type: 'rest' },
    { id: 'w4_sun', date: '2026-11-08', dow: 'Sun', short: '11/08', title: 'Tempo Conditioning', subtitle: 'Planned / in progress · tonight at home (CA) · 10\' easy + 1/1.5/1.5/1 km tempo + 10\' easy', type: 'conditioning' },
  ];
  // Phase 6 Week 5 (Mon Nov 9–Sun Nov 15, 2026). Ids prefixed w5_. Mon FB1 done (C/D skipped). Tue Easy Conditioning done (shortened). Wed FB2 done (Garmin; loads not auto-logged). Thu Interval Conditioning done Fri 11/13 (modified: 5 of 10). Fri is rest/moved. Sat Tempo Conditioning done Sun 11/15 (outdoor SF, LB 6:53/km). Sun's own session still awaits a screenshot.
  const WEEK5 = [
    { id: 'w5_mon', date: '2026-11-09', dow: 'Mon', short: '11/09', title: 'Full Body 1', subtitle: 'Squat Focused · ✓ Done 11/9 · squat 4 × 4 @ 124.7 kg · push-up 3 × 10 @ +20 kg · row 3 × 10 @ 38.6 kg · C/D skipped · G 25026807221', type: 'strength' },
    { id: 'w5_tue', date: '2026-11-10', dow: 'Tue', short: '11/10', title: 'Easy Conditioning', subtitle: 'Done 11/10 (shortened) · treadmill · 30:02 · HR 136/154 · no distance on Garmin · G 25038455131', type: 'conditioning' },
    { id: 'w5_wed', date: '2026-11-11', dow: 'Wed', short: '11/11', title: 'Full Body 2', subtitle: 'Press Focused · ✓ Garmin strength 42:44 · HR 103/162 · 306 kcal · G 25044757421 · loads not auto-logged', type: 'strength' },
    { id: 'w5_thu', date: '2026-11-12', dow: 'Thu', short: '11/12', title: 'Interval Conditioning', subtitle: 'Done Fri 11/13 (modified: 5 of 10, walk recoveries) · treadmill · 49:36 · HR 144/196 · LB 4:51/km · G 25071164087', type: 'conditioning' },
    { id: 'w5_fri', date: '2026-11-13', dow: 'Fri', short: '11/13', title: 'Rest', subtitle: 'Typical rest day · Thursday interval was moved and done today (see Thu / w5_thu)', type: 'rest' },
    { id: 'w5_sat', date: '2026-11-14', dow: 'Sat', short: '11/14', title: 'Tempo Conditioning', subtitle: 'Done Sun 11/15 (moved) · outdoor SF · 7.20 km · 52:39 · HR 148/167 · LB 6:53/km · G 25092449899', type: 'conditioning' },
    { id: 'w5_sun', date: '2026-11-15', dow: 'Sun', short: '11/15', title: 'Tempo Conditioning', subtitle: 'Session added once the app screenshot comes in', type: 'conditioning' },
  ];
  // Phase 6 Week 6 (Mon Nov 16–Sun Nov 22, 2026). Ids prefixed w6_. Mon FB1 done 11/16 (C/D skipped). Tue Easy Conditioning done 11/17 (50:07 of the 60 min plan). Wed FB2, Thu intervals, and Sat/Sun tempo skipped (family trip to AZ + short sleep; Wed 11/18 had 17.8k steps). Fri is the typical rest day. AM weigh-in Sun 11/22: 239.4 lb.
  const WEEK6 = [
    { id: 'w6_mon', date: '2026-11-16', dow: 'Mon', short: '11/16', title: 'Full Body 1', subtitle: 'Squat Focused · ✓ Done 11/16 evening · regular gym · squat 129.3 / 133.8 / 138.3 kg (305 lb × 3 confirmed) · B done (row swapped) · C/D skipped · Garmin strength 53:25 (moving 15:26) · HR 101/149 · Z1 19:51 · Z2 8:02 · Z3 1:41 · 357 kcal · G 25104157546', type: 'strength' },
    { id: 'w6_tue', date: '2026-11-17', dow: 'Tue', short: '11/17', title: 'Easy Conditioning', subtitle: '✓ Done 11/17 · 50:07 of 60 · 6.09 km / 3.79 mi · 8:13/km · HR 128/148 · Z1 9:26 · Z2 31:49 · Z3 8:27 · 547 kcal · G 25115527210', type: 'conditioning' },
    { id: 'w6_wed', date: '2026-11-18', dow: 'Wed', short: '11/18', title: 'Full Body 2', subtitle: 'Skipped · family trip upcoming · 17.8k steps walking (~9.2 mi) · short sleep', type: 'strength' },
    { id: 'w6_thu', date: '2026-11-19', dow: 'Thu', short: '11/19', title: 'Interval Conditioning', subtitle: 'Skipped · flight SFO→PHX (UA 2019, 6:55 PM PT) · short sleep', type: 'conditioning' },
    { id: 'w6_fri', date: '2026-11-20', dow: 'Fri', short: '11/20', title: 'Rest', subtitle: 'Typical rest day · in AZ (Mom morning appointment)', type: 'rest' },
    { id: 'w6_sat', date: '2026-11-21', dow: 'Sat', short: '11/21', title: 'Tempo Conditioning', subtitle: 'Skipped · family trip in AZ (Peoria / Mom care)', type: 'conditioning' },
    { id: 'w6_sun', date: '2026-11-22', dow: 'Sun', short: '11/22', title: 'Tempo Conditioning', subtitle: 'Skipped · travel day PHX→SFO (UA 2449) · AM weigh-in 239.4 lb at home', type: 'conditioning' },
  ];
  // Phase 6 Week 7 (Mon Nov 23–Sun Nov 29, 2026). Ids prefixed w7_. Mon FB1 partial: squat top 152 kg (335 lb), presumably 3 reps (unconfirmed); back-off 1 124.7 kg (275 lb); back-off 2 and accessories pending; Garmin 25179727838. Tue Easy Conditioning done (run option, treadmill 0%): LB 3.21 mi / 5.17 km in 50:07, HR 127/142, G 25190971876. AM weigh-in Wed 11/25: 241.2 lb (109.4 kg) at 7:00 AM PT; 7-day AM average 240.3 from 2 readings. Wed FB2 done (D skipped): press 3RM 83.9 kg (185 lb) × 3 (hard, ties 10/14 KPI); back-offs 70.3 kg (155 lb) × 3, twice (set 2 assumed); lunges 3 sets @ 18.1 kg (40 lb) DBs (reps NR); chins/dips 3 × 8 BW; curls 27.2 kg × 5/7/7; pushdowns 22.7 kg × 10, then 25 kg × 10, × 10. Garmin pending (started ~3:50–4:00 PM PT). Thu Interval Conditioning done (7 of 8 × 400 m, treadmill 0%): reps 1–5 at 7.9 mph (1:53/400 m, computed from belt speed), reps 6–7 at 7.7 mph (1:56/400 m); LB 7.86 mph (4:45/km, 7:38/mi) over 7 × 400 m in 13:17. Garmin work laps included pre-rep rest; G 25209122991 totals unchanged (5.35 km, 52:56, HR 145/189, 681 kcal). AM weigh-in Sun 11/29: 243.7 lb (110.5 kg); 7-day AM average 242.45 from 2 readings (11/25 241.2 and 11/29). +2.5 lb vs Wed 11/25. The 11/22 239.4 reading is now outside the 11/23–11/29 window. Sun 11/29 Tempo Conditioning done (run option, treadmill 0%): LB 8:02/km (12:55/mi, 4.64 mph) over 24 min of work, Garmin 5.42 km / 3.37 mi in 47:24, HR 137/156, G 25239124498. No Garmin activities on Fri 11/27 (typical rest) or Sat 11/28 (no session logged).
  const WEEK7 = [
    { id: 'w7_mon', date: '2026-11-23', dow: 'Mon', short: '11/23', title: 'Full Body 1', subtitle: 'Squat Focused · Partial · top 152 kg (335 lb), presumably 3 reps (unconfirmed) · back-off 1 124.7 kg (275 lb) · back-off 2 and accessories pending · Garmin strength 36:41 · HR 92/130 · 219 kcal · G 25179727838', type: 'strength' },
    { id: 'w7_tue', date: '2026-11-24', dow: 'Tue', short: '11/24', title: 'Easy Conditioning', subtitle: '✓ Done 11/24 · treadmill 0% · LB 3.21 mi / 5.17 km in 50:07 · 15:37/mi · 9:42/km · HR 127/142 · Z1 7:32 · Z2 40:48 · Z3 1:30 · 523 kcal · G 25190971876', type: 'conditioning' },
    { id: 'w7_wed', date: '2026-11-25', dow: 'Wed', short: '11/25', title: 'Full Body 2', subtitle: 'Press Focused · ✓ Done 11/25 (D skipped) · 3RM 83.9 kg (185 lb) × 3 (hard, ties 10/14 KPI) · back-offs 70.3 kg (155 lb) × 3 × 2 (set 2 assumed) · chins/dips 3 × 8 BW · AM weigh-in 241.2 lb · Garmin strength 91:43 · moving 33:35 · HR 103/167 · Z1 26:13 · Z2 14:50 · Z3 5:15 · Z4 1:45 · Z5 0 · 595 kcal · G 25201166918', type: 'strength' },
    { id: 'w7_thu', date: '2026-11-26', dow: 'Thu', short: '11/26', title: 'Interval Conditioning', subtitle: '✓ Done 11/26 · treadmill 0% · 7 of 8 × 400 m · LB 7.86 mph (4:45/km, 7:38/mi) in 13:17 · reps 1–5 @ 7.9 mph (1:53) · reps 6–7 @ 7.7 mph (1:56) · Garmin 5.35 km / 3.32 mi · 52:56 · HR 145/189 · Z1 4:13 · Z2 19:10 · Z3 14:18 · Z4 8:31 · Z5 6:15 · 681 kcal · G 25209122991', type: 'conditioning' },
    { id: 'w7_fri', date: '2026-11-27', dow: 'Fri', short: '11/27', title: 'Rest', subtitle: 'Typical rest day', type: 'rest' },
    { id: 'w7_sat', date: '2026-11-28', dow: 'Sat', short: '11/28', title: 'Tempo Conditioning', subtitle: 'Session added once the app screenshot comes in', type: 'conditioning' },
    { id: 'w7_sun', date: '2026-11-29', dow: 'Sun', short: '11/29', title: 'Tempo Conditioning', subtitle: '✓ Done 11/29 · treadmill 0% · LB 8:02/km (12:55/mi, 4.64 mph) over 24 min · Garmin 5.42 km / 3.37 mi · 47:24 · HR 137/156 · Z1 2:25 · Z2 15:43 · Z3 28:46 · 588 kcal · AM weigh-in 243.7 lb · G 25239124498', type: 'conditioning' },
  ];


  // Phase 6 Week 12 (Mon Dec 28, 2026-Sun Jan 3, 2027). Ids prefixed w12_. Mon 12/28 Garmin Strength Training G 25539209635 (no Marchon card received). Tue 12/29 Garmin Easy Conditioning run G 25551011448. Wed 12/30 Garmin Full Body 2 (Bench Focused) G 25558098680. Thu 12/31 Garmin Interval Conditioning G 25570978049. Fri 1/01 Garmin Indoor Cycling G 25579899291.
  const WEEK12 = [
    { id: 'w12_mon', date: '2026-12-28', dow: 'Mon', short: '12/28', title: 'Strength Training', subtitle: 'Garmin 12/28 · start 5:32 PM PT · Strength Training · 1:26:32 elapsed (moving 35:26) · 17 sets / 239 reps · HR 102/146 · below Z1 41:36 · Z1 29:36 · Z2 14:18 · Z3 1:03 · Z4 0 · Z5 0 · 535 kcal · G 25539209635 · exercises/weights not identified · no Marchon card received', type: 'strength' },
    { id: 'w12_tue', date: '2026-12-29', dow: 'Tue', short: '12/29', title: 'Easy Conditioning (run)', subtitle: '✓ Done 12/29 · start 5:59 PM PT · Garmin running · 6.81 km / 4.23 mi · 55:08 timer (elapsed 55:59, moving 54:44) · 8:06/km (13:02/mi, 7.41 km/h, 4.60 mph) · HR 138/169 · below Z1 0:19 · Z1 1:50 · Z2 30:27 · Z3 19:09 · Z4 3:23 · Z5 0 · 654 kcal · G 25551011448 · watch workout Easy Conditioning: pogo, 10 min easy, 8 × (3 min base + 30 s relaxed fast + 1:30 easy), 5 min easy · base HR 133–139 · 1:30 easy segments later avg 151–154', type: 'conditioning' },
    { id: 'w12_wed', date: '2026-12-30', dow: 'Wed', short: '12/30', title: 'Full Body 2 (Bench Focused)', subtitle: '✓ Done 12/30 · start 7:53 AM PT · Garmin strength · 1:13:13 timer (elapsed 1:14:35, moving 1:02:40) · 23 active sets / 139 reps · HR 105/151 · below Z1 29:00 · Z1 35:00 · Z2 4:18 · Z3 6:17 · Z4 0 · Z5 0 · 515 kcal · G 25558098680 · watch workout Full Body 2 (Bench Focused) · weights not recorded', type: 'strength' },
    { id: 'w12_thu', date: '2026-12-31', dow: 'Thu', short: '12/31', title: 'Interval Conditioning', subtitle: '✓ Done 12/31 · outdoor San Francisco · start 11:21 AM PT · 6.88 km / 4.27 mi · 52:32 timer (elapsed 52:41, moving 52:10) · 7:38/km (12:18/mi, 7.85 km/h, 4.88 mph) · HR 142/177 · below Z1 0:19 · Z1 4:29 · Z2 20:15 · Z3 15:23 · Z4 12:07 · Z5 0 · 656 kcal · G 25570978049 · 12 × 45 s VO2 with 1:15 easy, 3 min midpoint · work reps 4:27/km (7:09/mi, 8.39 mph) · rep avg HR 148–158', type: 'conditioning' },
    { id: 'w12_fri', date: '2027-01-01', dow: 'Fri', short: '1/01', title: 'Indoor Cycling', subtitle: 'Garmin 1/01 · start 10:21 AM PT · indoor cycling · 35:22 · no distance recorded · HR 104/121 · below Z1 9:56 · Z1 25:04 · Z2 0:22 · Z3–Z5 0 · 264 kcal · G 25579899291 · easy, mostly Z1 · typical Friday rest day · no Marchon card received', type: 'conditioning' },
  ];

  // Phase 6 Week 11 (Mon Dec 21-Sun Dec 27, 2026). Ids prefixed w11_. Mon 12/21 Garmin Strength G 25468983902. Tue 12/22 Garmin Indoor Cycling G 25479266226. Wed 12/23 Garmin Interval Conditioning G 25488757459.
  const WEEK11 = [
    { id: 'w11_mon', date: '2026-12-21', dow: 'Mon', short: '12/21', title: 'Strength Training', subtitle: 'Garmin 12/21 · start 6:46 PM PT · Strength Training · 1:19:08 elapsed (moving 35:56) · 19 sets / 206 reps · HR 102/139 · below Z1 34:41 · Z1 33:00 · Z2 11:22 · Z3 0:06 · Z4 0 · Z5 0 · 494 kcal · G 25468983902 · exercises/weights not identified · no Marchon card received', type: 'strength' },
    { id: 'w11_tue', date: '2026-12-22', dow: 'Tue', short: '12/22', title: 'Indoor Cycling', subtitle: 'Garmin 12/22 · start 5:50 PM PT · indoor cycling · 24:05 · no distance recorded · HR 106/118 · below Z1 6:58 · Z1 17:10 · Z2–Z5 0 · 204 kcal · G 25479266226 · easy, all below Z2 · no Marchon card received', type: 'conditioning' },
    { id: 'w11_wed', date: '2026-12-23', dow: 'Wed', short: '12/23', title: 'Interval Conditioning', subtitle: '✓ Done 12/23 · outdoor San Francisco · 7.60 km / 4.72 mi · 54:50 timer · 7:13/km (11:36/mi, 8.32 km/h, 5.17 mph) · HR 156/191 · Z1 1:03 · Z2 11:52 · Z3 16:06 · Z4 14:32 · Z5 11:05 · 773 kcal · G 25488757459 · 3 rounds of 3/2/1 min descending intervals', type: 'conditioning' },
  ];

  // Phase 6 Week 10 (Mon Dec 14-Sun Dec 20, 2026). Ids prefixed w10_. Mon 12/14 Garmin Strength Training G 25398876483 (no Marchon card received).
  const WEEK10 = [
    { id: 'w10_mon', date: '2026-12-14', dow: 'Mon', short: '12/14', title: 'Strength Training', subtitle: 'Garmin 12/14 · start 6:37 PM PT · Strength Training · 52:13 elapsed (moving 20:02) · 12 sets / 82 reps · HR 99/138 · Z1 20:03 · Z2 5:29 · Z3 0 · Z4 0 · Z5 0 · 349 kcal · G 25398876483 · exercises/weights not identified · no Marchon card received', type: 'strength' },
    { id: 'w10_tue', date: '2026-12-15', dow: 'Tue', short: '12/15', title: 'Easy Conditioning Day (run)', subtitle: 'Garmin 12/15 · start 7:48 AM PT · outdoor Alameda · 5.37 km / 3.34 mi · 41:50 elapsed (moving 41:39) · 7:47/km (12:32/mi, 7.70 km/h, 4.79 mph) · HR 136/159 · Z1 0:47 · Z2 21:15 · Z3 19:17 · Z4 0:03 · Z5 0 · 512 kcal · G 25404816379 · Easy Conditioning Day (Garmin name) · no Marchon card received', type: 'conditioning' },
    { id: 'w10_wed', date: '2026-12-16', dow: 'Wed', short: '12/16', title: 'Strength Training', subtitle: 'Garmin 12/16 · start 6:49 PM PT · Strength Training · 1:11:15 elapsed (moving 33:25) · 16 sets / 132 reps · HR 97/142 · Z1 26:26 · Z2 5:52 · Z3 0:17 · Z4 0 · Z5 0 · 419 kcal · G 25420453217 · exercises/weights not identified · no Marchon card received', type: 'strength' },
    { id: 'w10_thu', date: '2026-12-17', dow: 'Thu', short: '12/17', title: 'Treadmill run', subtitle: 'Garmin 12/17 · start 6:56 PM PT · treadmill · 4.61 km / 2.87 mi · 41:02 (moving 37:05) · 8:54/km (14:19/mi, 6.74 km/h, 4.19 mph) · HR 137/179 · Z1 2:40 · Z2 19:25 · Z3 14:22 · Z4 3:48 · Z5 0:08 · 511 kcal · G 25430234676 · easy opener then 4 harder ~1 min efforts · no Marchon card received', type: 'conditioning' },
    { id: 'w10_fri', date: '2026-12-18', dow: 'Fri', short: '12/18', title: 'Indoor Cycling', subtitle: 'Garmin 12/18 · start 6:23 AM PT · indoor cycling · 30:06 · no distance recorded · HR 118/133 · below Z1 1:02 · Z1 14:50 · Z2 14:13 · Z3–Z5 0 · 316 kcal · G 25434644260 · easy, all Z1–Z2 · typical Friday rest day · no Marchon card received', type: 'conditioning' },
    { id: 'w10_sat', date: '2026-12-19', dow: 'Sat', short: '12/19', title: 'Indoor Cycling', subtitle: 'Garmin 12/19 · start 9:20 AM PT · indoor cycling · 30:16 · no distance recorded · HR 122/135 · below Z1 0:53 · Z1 7:13 · Z2 22:10 · Z3–Z5 0 · 344 kcal · G 25446250911 · easy, all Z1–Z2 · no Marchon card received', type: 'conditioning' },
    { id: 'w10_sun', date: '2026-12-20', dow: 'Sun', short: '12/20', title: 'Treadmill run', subtitle: 'Garmin 12/20 · start 3:47 PM PT · treadmill · 3.59 km / 2.23 mi · 30:12 elapsed (moving 29:54) · 8:25/km (13:33/mi, 7.12 km/h, 4.43 mph) · HR 128/140 · below Z1 0:08 · Z1 1:37 · Z2 28:14 · Z3 0:13 · Z4 0 · Z5 0 · 344 kcal · G 25458342444 · easy, mostly Z2 · no Marchon card received', type: 'conditioning' },
  ];
  // Phase 6 Week 9 (Mon Dec 7-Sun Dec 13, 2026). Ids prefixed w9_. Tue 12/08 Garmin Strength Training G 25338351858 (no Marchon card received). Mon 12/07 Garmin treadmill run G 25326877194, start 7:40 PM PT: 3.33 km / 2.07 mi in 30:05 elapsed (moving 29:50), HR avg 128 / max 142, 346 kcal. Zones Z1 1:31 / Z2 27:21 / Z3 0:59 / Z4 0 / Z5 0. No Marchon card received for Week 9 Monday; not inventing a prescription. By HR this was an easy effort (avg 128 in Z2; easy/base allows low to mid 140s).
  const WEEK9 = [
    { id: 'w9_mon', date: '2026-12-07', dow: 'Mon', short: '12/07', title: 'Treadmill run', subtitle: 'Garmin 12/07 · start 7:40 PM PT · 3.33 km / 2.07 mi · 30:05 · moving 29:50 · 9:02/km (14:33/mi, 4.12 mph) · HR 128/142 · Z1 1:31 · Z2 27:21 · Z3 0:59 · Z4 0 · Z5 0 · 346 kcal · G 25326877194 · no Marchon card received', type: 'conditioning' },
    { id: 'w9_tue', date: '2026-12-08', dow: 'Tue', short: '12/08', title: 'Strength Training', subtitle: 'Garmin 12/08 · start 7:29 PM PT · Strength Training · 44:32 elapsed (moving 21:12) · 10 sets / 75 reps · HR 100/138 · Z1 15:30 · Z2 8:41 · Z3 0:07 · Z4 0 · Z5 0 · 297 kcal · G 25338351858 · exercises/weights not identified · no Marchon card received', type: 'strength' },
    { id: 'w9_wed', date: '2026-12-09', dow: 'Wed', short: '12/09', title: 'Strength Training', subtitle: 'Garmin 12/09 · start 7:21 PM PT · Strength Training · 42:50 elapsed (moving 20:01) · 8 sets / 133 reps · HR 90/151 · Z1 7:08 · Z2 3:00 · Z3 1:15 · Z4 0 · Z5 0 · 228 kcal · G 25348884831 · exercises/weights not identified · no Marchon card received', type: 'strength' },
    { id: 'w9_thu', date: '2026-12-10', dow: 'Thu', short: '12/10', title: 'Two runs', subtitle: 'Garmin 12/10 · two runs · A 6:48 PM PT 1.93 km / 1.20 mi · 17:00 · 8:49/km (14:12/mi, 4.23 mph) · HR 124/133 · Z1 1:14 · Z2 15:23 · 191 kcal · G 25358706207 · B 7:08 PM PT 0.92 km / 0.57 mi · 5:19 · 5:48/km (9:19/mi, 6.44 mph) · HR 165/181 · Z4 2:33 · Z5 1:39 · 91 kcal · G 25358735880 · no Marchon card received', type: 'conditioning' },
  ];
  // Phase 6 Week 8 (Mon Nov 30–Sun Dec 6, 2026). Ids prefixed w8_. Mon FB1 partial: warmup done, squat 3 × 2 @ 152 kg (335 lb), all sets at 335 assumed from Terry's reply; B–D skipped (before-work time limit; Terry said B–E, card lists A–D only). Garmin 25247173016 47.7 min HR 92/127 237 kcal. Thu 12/03 Interval Conditioning done (run option, treadmill 0%): WU 18 min (not 20); 5 × 200 m at 7.9 / 8.0 / 8.0 / 8.0 / assumed 8.0 (unconfirmed) mph; LB 7.98 mph (4:40/km, 7:31/mi) over 1,000 m in 4:40; CD 10 min easy; Garmin not synced yet. Tue 12/01 and Wed 12/02: no session logged, no Garmin activity (not inventing, not marked skipped). Fri–Sun not added yet.
  const WEEK8 = [
    { id: 'w8_mon', date: '2026-11-30', dow: 'Mon', short: '11/30', title: 'Full Body 1', subtitle: 'Squat Focused · Partial · warmup done · squat 3 × 2 @ 152 kg (335 lb), all sets at 335 assumed · B–D skipped (before-work time limit) · Garmin 47.7 min · HR 92/127 · 237 kcal · G 25247173016', type: 'strength' },
    { id: 'w8_tue', date: '2026-12-01', dow: 'Tue', short: '12/01', title: 'Not added yet', subtitle: 'No session logged · no Garmin activity on 12/01 · not inventing a workout', type: 'conditioning' },
    { id: 'w8_wed', date: '2026-12-02', dow: 'Wed', short: '12/02', title: 'Not added yet', subtitle: 'No session logged · no Garmin activity on 12/02 · not inventing a workout', type: 'strength' },
    { id: 'w8_thu', date: '2026-12-03', dow: 'Thu', short: '12/03', title: 'Interval Conditioning', subtitle: '✓ Done 12/03 · treadmill 0% · WU 18 min (not 20) · 5 × 200 m · LB 7.98 mph (4:40/km, 7:31/mi) · rep 1 @ 7.9 mph (4:43/km) · reps 2–4 @ 8.0 (4:40/km) · rep 5 assumed 8.0, unconfirmed · CD 10 min easy · Garmin 2.83 km / 1.76 mi · 32:34 · HR 134/174 · Z1 2:48 · Z2 21:46 · Z3 3:49 · Z4 3:54 · Z5 0 · 388 kcal · G 25280033438', type: 'conditioning' },
  ];
  WEEK.forEach(d => { d.week = 1; });
  WEEK2.forEach(d => { d.week = 2; });
  WEEK3.forEach(d => { d.week = 3; });
  WEEK4.forEach(d => { d.week = 4; });
  WEEK5.forEach(d => { d.week = 5; });
  WEEK6.forEach(d => { d.week = 6; });
  WEEK7.forEach(d => { d.week = 7; });
  WEEK8.forEach(d => { d.week = 8; });
  WEEK9.forEach(d => { d.week = 9; });
  WEEK10.forEach(d => { d.week = 10; });
  WEEK11.forEach(d => { d.week = 11; });
  WEEK12.forEach(d => { d.week = 12; });
  const WEEKS = {
    1: { label: 'Week 1', range: 'Oct 11–17, 2026', days: WEEK },
    2: { label: 'Week 2', range: 'Oct 19–25, 2026', days: WEEK2 },
    3: { label: 'Week 3', range: 'Oct 26–Nov 1, 2026', days: WEEK3 },
    4: { label: 'Week 4', range: 'Nov 2–8, 2026', days: WEEK4 },
    5: { label: 'Week 5', range: 'Nov 9–15, 2026', days: WEEK5 },
    6: { label: 'Week 6', range: 'Nov 16–22, 2026', days: WEEK6 },
    7: { label: 'Week 7', range: 'Nov 23–29, 2026', days: WEEK7 },
    8: { label: 'Week 8', range: 'Nov 30–Dec 6, 2026', days: WEEK8 },
    9: { label: 'Week 9', range: 'Dec 7–13, 2026', days: WEEK9 },
    10: { label: 'Week 10', range: 'Dec 14–20, 2026', days: WEEK10 },
    11: { label: 'Week 11', range: 'Dec 21–27, 2026', days: WEEK11 },
    12: { label: 'Week 12', range: 'Dec 28, 2026–Jan 3, 2027', days: WEEK12 },
  };
  const ALL_DAYS = WEEK.concat(WEEK2, WEEK3, WEEK4, WEEK5, WEEK6, WEEK7, WEEK8, WEEK9, WEEK10, WEEK11, WEEK12);

  // Terry shifted: Thu Oct 15 → Interval / TT session (not calendar Deadlift day)
  const DEFAULT_SESSION_FOR_TODAY = 'wed';

  const SESSIONS = {
    sun: {
      name: 'Full Body 1 (Squat Focused)',
      kpi: '3RM Back Squat',
      blocks: [
        {
          id: 'wu', title: 'Warm-up Circuit', meta: '2–3 rounds, easy',
          sets: [
            { id: 'wu1', label: 'Circuit round 1', fields: ['notes'] },
            { id: 'wu2', label: 'Circuit round 2', fields: ['notes'] },
            { id: 'wu3', label: 'Circuit round 3 (optional)', fields: ['notes'] },
          ],
        },
        {
          id: 'bs', title: 'Back Squat', meta: 'KPI: build to 3RM, then back-off', kpi: '3rm_back_squat',
          cues: "Done Mon 10/12: 142.88 kg (315 lb) × 3 @ RPE 9 (Marchon history 11/23; previously rounded 142.9 kg. Remy's log, workout 867, has the RPE). One work set of 3. Back-off sets not logged.",
          sets: [
            { id: 'bs_build', label: '3RM build / result', fields: ['weight', 'reps', 'rpe'], kpiField: true },
            { id: 'bs_bo1', label: 'Back-off set 1', fields: ['weight', 'reps', 'rpe'] },
            { id: 'bs_bo2', label: 'Back-off set 2', fields: ['weight', 'reps', 'rpe'] },
            { id: 'bs_bo3', label: 'Back-off set 3', fields: ['weight', 'reps', 'rpe'] },
          ],
        },
        {
          id: 'pp', title: 'Push + Pull', meta: 'Weighted push-ups · Cable seated row',
          cues: "Done Mon 10/12: weighted push-up 3 × 10 @ 20.4 kg (45 lb); cable seated row 36.3 kg (80 lb) × 10, then 40.8 kg (90 lb) × 12 × 2 (Remy's log).",
          sets: [
            { id: 'pu1', label: 'Weighted push-ups 1', fields: ['weight', 'reps', 'rpe'] },
            { id: 'pu2', label: 'Weighted push-ups 2', fields: ['weight', 'reps', 'rpe'] },
            { id: 'pu3', label: 'Weighted push-ups 3', fields: ['weight', 'reps', 'rpe'] },
            { id: 'csr1', label: 'Cable seated row 1', fields: ['weight', 'reps', 'rpe'] },
            { id: 'csr2', label: 'Cable seated row 2', fields: ['weight', 'reps', 'rpe'] },
            { id: 'csr3', label: 'Cable seated row 3', fields: ['weight', 'reps', 'rpe'] },
          ],
        },
        {
          id: 'gl', title: 'Glute Accessory', meta: 'Hip thrust · 3 sets',
          sets: [
            { id: 'ht1', label: 'Hip thrust 1', fields: ['weight', 'reps', 'rpe'] },
            { id: 'ht2', label: 'Hip thrust 2', fields: ['weight', 'reps', 'rpe'] },
            { id: 'ht3', label: 'Hip thrust 3', fields: ['weight', 'reps', 'rpe'] },
          ],
        },
        {
          id: 'fin', title: 'Bicep / Tricep / Abs Finisher', meta: 'Arms + core',
          sets: [
            { id: 'bi1', label: 'Biceps', fields: ['weight', 'reps', 'notes'] },
            { id: 'tr1', label: 'Triceps', fields: ['weight', 'reps', 'notes'] },
            { id: 'ab1', label: 'Abs', fields: ['reps', 'notes'] },
          ],
        },
      ],
    },
    mon: {
      name: 'Easy Conditioning',
      modality: true,
      blocksRun: [
        {
          id: 'pogo', title: 'Pogo Jump Warm-up', meta: '1 set · 1–2 rounds',
          sets: [{ id: 'pogo1', label: 'Pogo jumps', fields: ['notes'] }],
        },
        {
          id: 'easy_run', title: 'Easy Run', meta: 'Z2 · HR under 139 bpm · ~7:30–8:15/km · 12:04–13:17/mi',
          sets: [
            { id: 'er10', label: '10 min easy · Z2 HR <139', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
            { id: 'er25', label: '25 min base · Z2 HR <139', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
            { id: 'er5', label: '5 min easy · Z2 HR <139', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          ],
        },
      ],
      blocksRow: [
        {
          id: 'pogo_r', title: 'Pogo Jump Warm-up', meta: '1 set · 1–2 rounds',
          sets: [{ id: 'pogo_r1', label: 'Pogo jumps', fields: ['notes'] }],
        },
        {
          id: 'easy_row', title: 'Easy Row', meta: '18 s/m easy · 20 s/m base',
          sets: [
            { id: 'row10', label: '10 min easy (~18 s/m)', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
            { id: 'row25', label: '25 min base (~20 s/m)', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
            { id: 'row5', label: '5 min easy', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          ],
        },
      ],
    },
    tue: {
      name: 'Full Body 2 (Press Focused)',
      kpi: '3RM Strict Press',
      blocks: [
        {
          id: 'sm', title: 'Shoulder Mobility Warm-up', meta: 'Openers + band work',
          sets: [{ id: 'sm1', label: 'Mobility circuit', fields: ['notes'] }],
        },
        {
          id: 'sp', title: 'Strict Press', meta: 'KPI: 3RM then back-off', kpi: '3rm_strict_press',
          sets: [
            { id: 'sp_build', label: '3RM build / result', fields: ['weight', 'reps', 'rpe'], kpiField: true },
            { id: 'sp_bo1', label: 'Back-off set 1', fields: ['weight', 'reps', 'rpe'] },
            { id: 'sp_bo2', label: 'Back-off set 2', fields: ['weight', 'reps', 'rpe'] },
            { id: 'sp_bo3', label: 'Back-off set 3', fields: ['weight', 'reps', 'rpe'] },
          ],
        },
        {
          id: 'qg', title: 'Quad + Glute Accessory', meta: 'Split lunges',
          sets: [
            { id: 'sl1', label: 'Split lunge 1', fields: ['weight', 'reps', 'rpe'] },
            { id: 'sl2', label: 'Split lunge 2', fields: ['weight', 'reps', 'rpe'] },
            { id: 'sl3', label: 'Split lunge 3', fields: ['weight', 'reps', 'rpe'] },
          ],
        },
        {
          id: 'pu', title: 'Pull-up / Chin-ups', meta: 'Strict preferred',
          sets: [
            { id: 'pull1', label: 'Set 1', fields: ['weight', 'reps', 'rpe'] },
            { id: 'pull2', label: 'Set 2', fields: ['weight', 'reps', 'rpe'] },
            { id: 'pull3', label: 'Set 3', fields: ['weight', 'reps', 'rpe'] },
          ],
        },
        {
          id: 'calf', title: 'Calves Accessory', meta: 'Standing or seated',
          sets: [
            { id: 'c1', label: 'Calves 1', fields: ['weight', 'reps'] },
            { id: 'c2', label: 'Calves 2', fields: ['weight', 'reps'] },
            { id: 'c3', label: 'Calves 3', fields: ['weight', 'reps'] },
          ],
        },
        {
          id: 'arms', title: 'Biceps / Triceps Finisher', meta: 'Arms',
          sets: [
            { id: 'bi', label: 'Biceps', fields: ['weight', 'reps', 'notes'] },
            { id: 'tr', label: 'Triceps', fields: ['weight', 'reps', 'notes'] },
          ],
        },
      ],
    },
    wed: {
      name: 'Interval Conditioning · 10-min TT',
      kpi: '10min Max Distance Run',
      modality: true,
      showTtTargets: true,
      blocksRun: [
        {
          id: 'pogo', title: 'Pogo Jump Warm-up', meta: '1–2 rounds',
          sets: [{ id: 'pogo1', label: 'Pogo jumps', fields: ['notes'] }],
        },
        {
          id: 'wu_run', title: 'Easy Warm-up + Strides', meta: '20 min easy · Z2 HR <139 · 3×20s strides',
          sets: [
            { id: 'wu20', label: '20 min easy · Z2 HR <139 (~7:30–8:15/km · 12:04–13:17/mi)', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
            { id: 'str1', label: 'Stride 1 · 20s', fields: ['notes'] },
            { id: 'str2', label: 'Stride 2 · 20s', fields: ['notes'] },
            { id: 'str3', label: 'Stride 3 · 20s', fields: ['notes'] },
          ],
        },
        {
          id: 'tt', title: '10-min Max Distance TT', meta: 'HARD · KPI · target 2.0 km / 1.24 mi · stretch 2.06 km / 1.28 mi', kpi: '10min_tt',
          sets: [
            {
              id: 'tt_result', label: 'TT result',
              fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'],
              kpiField: true,
            },
          ],
        },
        {
          id: 'cd', title: 'Cooldown', meta: '10 min easy · Z2 HR <139',
          sets: [{ id: 'cd10', label: '10 min easy jog', fields: ['distance', 'avgHr', 'notes'] }],
        },
      ],
      blocksRow: [
        {
          id: 'pogo_r', title: 'Pogo Jump Warm-up', meta: '1–2 rounds',
          sets: [{ id: 'pogo_r1', label: 'Pogo jumps', fields: ['notes'] }],
        },
        {
          id: 'wu_row', title: 'Easy Row + Sprints', meta: '10 min easy with 20s sprints',
          sets: [
            { id: 'rwu10', label: '10 min easy + 20s sprints', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          ],
        },
        {
          id: 'tt_row', title: '2k Row TT', meta: 'KPI · all-out 2000m', kpi: '2k_row',
          sets: [
            { id: 'row2k', label: '2k result', fields: ['time', 'avgHr', 'rpe', 'notes'], kpiField: true },
          ],
        },
        {
          id: 'cd_row', title: 'Cooldown', meta: '5 min easy',
          sets: [{ id: 'rcd5', label: '5 min easy', fields: ['distance', 'avgHr', 'notes'] }],
        },
      ],
    },
    thu: {
      name: 'Full Body 3 (Deadlift Focused)',
      kpi: '3RM Deadlift',
      blocks: [
        {
          id: 'wu', title: 'Warm-up', meta: 'Hinge prep + activation',
          sets: [{ id: 'wu1', label: 'Warm-up circuit', fields: ['notes'] }],
        },
        {
          id: 'dl', title: 'Deadlift', meta: 'KPI: build to 3RM, then back-off', kpi: '3rm_deadlift',
          sets: [
            { id: 'dl_build', label: '3RM build / result', fields: ['weight', 'reps', 'rpe'], kpiField: true },
            { id: 'dl_bo1', label: 'Back-off set 1', fields: ['weight', 'reps', 'rpe'] },
            { id: 'dl_bo2', label: 'Back-off set 2', fields: ['weight', 'reps', 'rpe'] },
            { id: 'dl_bo3', label: 'Back-off set 3', fields: ['weight', 'reps', 'rpe'] },
          ],
        },
        {
          id: 'acc', title: 'Accessories', meta: 'Posterior + upper',
          sets: [
            { id: 'a1', label: 'Accessory 1', fields: ['weight', 'reps', 'notes'] },
            { id: 'a2', label: 'Accessory 2', fields: ['weight', 'reps', 'notes'] },
            { id: 'a3', label: 'Accessory 3', fields: ['weight', 'reps', 'notes'] },
          ],
        },
        {
          id: 'fin', title: 'Finisher', meta: 'Arms / core as prescribed',
          sets: [{ id: 'f1', label: 'Finisher', fields: ['notes', 'rpe'] }],
        },
      ],
    },
    fri: {
      name: 'Tempo Conditioning',
      modality: true,
      blocksRun: [
        {
          id: 'pogo', title: 'Pogo Jump Warm-up', meta: '1–2 rounds',
          sets: [{ id: 'pogo1', label: 'Pogo jumps', fields: ['notes'] }],
        },
        {
          id: 'wu', title: 'Easy Warm-up', meta: '15 min easy · Z2 HR <139',
          sets: [{ id: 'wu15', label: '15 min easy · Z2 HR <139', fields: ['distance', 'avgHr', 'notes'] }],
        },
        {
          id: 'tempo', title: 'Tempo Intervals', meta: 'MODERATE · 6 min @ Z3 HR 139–158 (cap 158) + 2 min easy × 3–4',
          sets: [
            { id: 't1', label: 'Tempo 1 · 6 min · HR 139–158', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
            { id: 'tr1', label: 'Easy jog 2 min', fields: ['notes'] },
            { id: 't2', label: 'Tempo 2 · 6 min · HR 139–158', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
            { id: 'tr2', label: 'Easy jog 2 min', fields: ['notes'] },
            { id: 't3', label: 'Tempo 3 · 6 min · HR 139–158', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
            { id: 'tr3', label: 'Easy jog 2 min', fields: ['notes'] },
            { id: 't4', label: 'Tempo 4 · 6 min · HR 139–158 (optional)', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          ],
        },
        {
          id: 'cd', title: 'Cooldown', meta: '5 min easy · Z2 HR <139',
          sets: [{ id: 'cd5', label: '5 min cooldown', fields: ['distance', 'avgHr', 'notes'] }],
        },
      ],
      blocksRow: [
        {
          id: 'pogo_r', title: 'Pogo Jump Warm-up', meta: '1–2 rounds',
          sets: [{ id: 'pogo_r1', label: 'Pogo jumps', fields: ['notes'] }],
        },
        {
          id: 'wu_r', title: 'Easy Warm-up', meta: '10 min easy',
          sets: [{ id: 'rwu10', label: '10 min easy', fields: ['distance', 'avgHr', 'notes'] }],
        },
        {
          id: 'tempo_r', title: 'Tempo Row', meta: 'MODERATE · 6 min @ 20–24 s/m · HR 139–158 (cap 158) + 2 min rest × 4',
          sets: [
            { id: 'rt1', label: 'Tempo 1 · 6 min · HR 139–158', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
            { id: 'rtr1', label: 'Rest 2 min', fields: ['notes'] },
            { id: 'rt2', label: 'Tempo 2 · 6 min · HR 139–158', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
            { id: 'rtr2', label: 'Rest 2 min', fields: ['notes'] },
            { id: 'rt3', label: 'Tempo 3 · 6 min · HR 139–158', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
            { id: 'rtr3', label: 'Rest 2 min', fields: ['notes'] },
            { id: 'rt4', label: 'Tempo 4 · 6 min · HR 139–158', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          ],
        },
        {
          id: 'cd_r', title: 'Cooldown', meta: '10 min easy',
          sets: [{ id: 'rcd10', label: '10 min easy', fields: ['distance', 'avgHr', 'notes'] }],
        },
      ],
    },
    w2_mon: {
      name: 'Full Body 1 (Squat Focused)',
      weightUnit: 'kg',
      duration: '~45 min',
      blocks: [
        {
          id: 'wu', title: 'Warm Up', meta: 'Circuit · repeat 2x · rest as needed',
          cues: '1 min Bike Erg · 10/10 Split Stance Leaps · 6 reps 90/90 Hip Rotations. Can add med ball load to leaps. Use 20kg plate to increase ROM. Keep knees at 90° on hip rotations.',
          sets: [
            { id: 'wu1', label: 'Round 1 · Bike Erg 1 min · Leaps 10/10 · 90/90 x6', fields: ['notes'] },
            { id: 'wu2', label: 'Round 2 · Bike Erg 1 min · Leaps 10/10 · 90/90 x6', fields: ['notes'] },
          ],
        },
        {
          id: 'bs', title: 'A. Back Squat', meta: '4 x 6 Barbell Back Squat · 2 min rest · RPE 6/7',
          cues: 'Keep loads close together across sets, can increase each set. Hotel swap: goblet / DB front squat 4x8–10.',
          sets: [
            { id: 'bs1', label: 'Set 1 · 6 reps', fields: ['weight', 'reps', 'rpe'] },
            { id: 'bs2', label: 'Set 2 · 6 reps', fields: ['weight', 'reps', 'rpe'] },
            { id: 'bs3', label: 'Set 3 · 6 reps', fields: ['weight', 'reps', 'rpe'] },
            { id: 'bs4', label: 'Set 4 · 6 reps', fields: ['weight', 'reps', 'rpe'] },
          ],
        },
        {
          id: 'pp', title: 'B. Pec + Lat Accessory', meta: 'Push + Pull superset · 3 sets · 2 min rest between · 0–1 RIR',
          cues: 'Progress loads/reps from last week. Push up: bodyweight or plate on back, can push up off DBs for ROM. Row: lat focused, elbow finishes in line with body, neutral grip, straps if you can. Swap: 1-arm DB row. Dual pulley row OK.',
          sets: [
            { id: 'pu1', label: 'Weighted Push Up 1 · 10–15', fields: ['weight', 'reps', 'rpe'] },
            { id: 'csr1', label: 'Cable Seated Row 1 · 8–12', fields: ['weight', 'reps', 'rpe'] },
            { id: 'pu2', label: 'Weighted Push Up 2 · 10–15', fields: ['weight', 'reps', 'rpe'] },
            { id: 'csr2', label: 'Cable Seated Row 2 · 8–12', fields: ['weight', 'reps', 'rpe'] },
            { id: 'pu3', label: 'Weighted Push Up 3 · 10–15', fields: ['weight', 'reps', 'rpe'] },
            { id: 'csr3', label: 'Cable Seated Row 3 · 8–12', fields: ['weight', 'reps', 'rpe'] },
          ],
        },
        {
          id: 'gl', title: 'C. Glute Accessory', meta: 'Barbell Hip Thrust · 3 x 8–12 · 2 min rest · 0–1 RIR',
          cues: 'Ribs tucked, drive hips high. Smith machine OK. Swap: single-leg DB hip thrust.',
          sets: [
            { id: 'ht1', label: 'Hip Thrust 1 · 8–12', fields: ['weight', 'reps', 'rpe'] },
            { id: 'ht2', label: 'Hip Thrust 2 · 8–12', fields: ['weight', 'reps', 'rpe'] },
            { id: 'ht3', label: 'Hip Thrust 3 · 8–12', fields: ['weight', 'reps', 'rpe'] },
          ],
        },
        {
          id: 'fin', title: 'D. Bicep, Tricep + Ab Accessory', meta: 'Arms + Abs · repeat 3x · 2 min rest between rounds · 0–1 RIR',
          cues: 'Ez Bar Preacher Curl: full arm extension at bottom (standing curl if no preacher bench). Cable Rope Push Down: upper arm stays at side. Rope Cable Crunch: move through spine, not hips.',
          sets: [
            { id: 'bi1', label: 'R1 · Ez Bar Preacher Curl · 10–15', fields: ['weight', 'reps'] },
            { id: 'tr1', label: 'R1 · Cable Rope Push Down · 10–15', fields: ['weight', 'reps'] },
            { id: 'ab1', label: 'R1 · Rope Cable Crunch · 10–15', fields: ['weight', 'reps'] },
            { id: 'bi2', label: 'R2 · Ez Bar Preacher Curl · 10–15', fields: ['weight', 'reps'] },
            { id: 'tr2', label: 'R2 · Cable Rope Push Down · 10–15', fields: ['weight', 'reps'] },
            { id: 'ab2', label: 'R2 · Rope Cable Crunch · 10–15', fields: ['weight', 'reps'] },
            { id: 'bi3', label: 'R3 · Ez Bar Preacher Curl · 10–15', fields: ['weight', 'reps'] },
            { id: 'tr3', label: 'R3 · Cable Rope Push Down · 10–15', fields: ['weight', 'reps'] },
            { id: 'ab3', label: 'R3 · Rope Cable Crunch · 10–15', fields: ['weight', 'reps'] },
          ],
        },
      ],
    },
    w2_tue: {
      name: 'Easy Conditioning',
      modality: true,
      hrCard: 'easy2',
      blocksRun: [
        {
          id: 'pogo', title: 'Pogo Jump Series', meta: '1 set of 1–2 reps · take yourself through 1–2 full rounds',
          sets: [{ id: 'pogo1', label: 'Pogo jumps', fields: ['notes'] }],
        },
        {
          id: 'easy_run', title: 'Easy Run Warm-up', meta: '10 min easy · RPE 3–4 (low Z2) · HR <139',
          cues: 'Option 1 (Run) or Option 2 (Row), not both.',
          sets: [{ id: 'er10', label: '10 min easy · RPE 3–4', fields: ['distance', 'avgHr', 'rpe', 'notes'] }],
        },
        {
          id: 'base', title: 'Base Intervals', meta: 'Repeat 3x · 8 min @ base · 2 min easy jog (float) · RPE 4–5 (high Z2 / low Z3)',
          sets: [
            { id: 'b1', label: 'Base 1 · 8 min · RPE 4–5', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
            { id: 'b2', label: 'Base 2 · 8 min · RPE 4–5', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
            { id: 'b3', label: 'Base 3 · 8 min · RPE 4–5', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          ],
        },
        {
          id: 'cd', title: 'Cool Down', meta: '5 min easy',
          sets: [{ id: 'cd5', label: '5 min cool down', fields: ['distance', 'avgHr', 'notes'] }],
        },
      ],
      blocksRow: [
        {
          id: 'pogo_r', title: 'Pogo Jump Series', meta: '1 set of 1–2 reps · 1–2 full rounds',
          sets: [{ id: 'pogo_r1', label: 'Pogo jumps', fields: ['notes'] }],
        },
        {
          id: 'easy_row', title: 'Easy Row Warm-up', meta: '10 min easy row · RPE 3–4 (low Z2)',
          cues: 'Option 1 (Run) or Option 2 (Row), not both.',
          sets: [{ id: 'row10', label: '10 min easy row', fields: ['distance', 'avgHr', 'rpe', 'notes'] }],
        },
        {
          id: 'base_r', title: 'Base Intervals (Row)', meta: 'Repeat 3x · 8 min row erg @ 20–22 s/m (base) · 2 min complete rest · RPE 4–5 (high Z2 / low Z3)',
          sets: [
            { id: 'rb1', label: 'Base 1 · 8 min · 20–22 s/m', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
            { id: 'rb2', label: 'Base 2 · 8 min · 20–22 s/m', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
            { id: 'rb3', label: 'Base 3 · 8 min · 20–22 s/m', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          ],
        },
        {
          id: 'cd_r', title: 'Cool Down', meta: '5 min easy row',
          sets: [{ id: 'rcd5', label: '5 min cool down', fields: ['distance', 'avgHr', 'notes'] }],
        },
      ],
    },
    w2_wed: {
      name: 'Full Body 2 (Press Focused)',
      weightUnit: 'kg',
      blocks: [
        {
          id: 'sm', title: 'Warm up · Shoulder WU', meta: 'Repeat 2x · 1 min Ski Erg · 5/5 KB Arm Bar · 10–15 Cable Face Pull · 2 min rest between rounds',
          cues: 'KB Arm Bar: 5 reps on each arm; focus on reaching to the ceiling on each arm. Cable Face Pull: can use a band if this is easier. Rest as much as you need between rounds.',
          sets: [
            { id: 'sm1', label: 'Round 1 · Ski Erg 1 min · KB Arm Bar 5/5 · Face Pull 10–15', fields: ['notes'] },
            { id: 'sm2', label: 'Round 2 · Ski Erg 1 min · KB Arm Bar 5/5 · Face Pull 10–15', fields: ['notes'] },
          ],
        },
        {
          id: 'sp', title: 'A. Strict Press', meta: '4 sets x 6 reps Barbell Strict Press · 2 min rest · RPE 6/7',
          cues: 'Make sure the bar touches the collarbone with each rep. Aim to hit similar loads across all sets or aim to increase from set to set. Rest as much as you need between sets.',
          sets: [
            { id: 'sp1', label: 'Set 1 · 6 reps', fields: ['weight', 'reps', 'rpe'] },
            { id: 'sp2', label: 'Set 2 · 6 reps', fields: ['weight', 'reps', 'rpe'] },
            { id: 'sp3', label: 'Set 3 · 6 reps', fields: ['weight', 'reps', 'rpe'] },
            { id: 'sp4', label: 'Set 4 · 6 reps', fields: ['weight', 'reps', 'rpe'] },
          ],
        },
        {
          id: 'qg', title: 'B. Quad + Glute Accessory', meta: 'DB Lunge · 3 sets x 8–10 reps Deficit DB Reverse Lunge (each leg) · 2 min rest · 0–1 RIR',
          cues: 'Progress loads or reps from last week where possible. Use a 20kg plate or something to raise the front leg. Allow both the knee and the hip to bend equally. Use straps if you have access. 8–10 on each leg. 2 min programmed but rest as much as you need. Options: Smith machine or barbell instead if more comfortable.',
          sets: [
            { id: 'sl1', label: 'Set 1 · 8–10 each leg', fields: ['weight', 'reps', 'rpe'] },
            { id: 'sl2', label: 'Set 2 · 8–10 each leg', fields: ['weight', 'reps', 'rpe'] },
            { id: 'sl3', label: 'Set 3 · 8–10 each leg', fields: ['weight', 'reps', 'rpe'] },
          ],
        },
        {
          id: 'pu', title: 'C. Pull Up + Dip', meta: 'Chin up + Dip superset · 3 sets · 6–10 Chin Up · 6–10 Strict Dip · 2 min rest between supersets · 0–1 RIR',
          cues: 'Add weight if you can to either exercise; progress loads or reps from last week. Chin up: palms facing you, straps if you have access, arms fully straight at the bottom and chin over the bar at the top, band if you need assistance. Dip: elbow comes below the line of the shoulder at the bottom, band if you need assistance.',
          sets: [
            { id: 'chin1', label: 'R1 · Chin Up · 6–10', fields: ['weight', 'reps', 'rpe'] },
            { id: 'dip1', label: 'R1 · Strict Dip · 6–10', fields: ['weight', 'reps', 'rpe'] },
            { id: 'chin2', label: 'R2 · Chin Up · 6–10', fields: ['weight', 'reps', 'rpe'] },
            { id: 'dip2', label: 'R2 · Strict Dip · 6–10', fields: ['weight', 'reps', 'rpe'] },
            { id: 'chin3', label: 'R3 · Chin Up · 6–10', fields: ['weight', 'reps', 'rpe'] },
            { id: 'dip3', label: 'R3 · Strict Dip · 6–10', fields: ['weight', 'reps', 'rpe'] },
          ],
        },
        {
          id: 'dc', title: 'D. Delts + Calfs Accessory', meta: 'Superset · 3 sets · 10–15 Single Arm Rear Delt Fly · 10–15 Single Leg Seated Calf Raise · 2 min rest · 0–1 RIR',
          cues: 'Progress loads or reps from last week. Cable rear delt fly: slight bend in the elbow, drive the arm behind the body, cuffs if you have them. Seated calf raise: calf machine if you have one, if not a DB or sandbag on the knee works well.',
          sets: [
            { id: 'rdf1', label: 'R1 · Single Arm Rear Delt Fly · 10–15', fields: ['weight', 'reps'] },
            { id: 'calf1', label: 'R1 · Single Leg Seated Calf Raise · 10–15', fields: ['weight', 'reps'] },
            { id: 'rdf2', label: 'R2 · Single Arm Rear Delt Fly · 10–15', fields: ['weight', 'reps'] },
            { id: 'calf2', label: 'R2 · Single Leg Seated Calf Raise · 10–15', fields: ['weight', 'reps'] },
            { id: 'rdf3', label: 'R3 · Single Arm Rear Delt Fly · 10–15', fields: ['weight', 'reps'] },
            { id: 'calf3', label: 'R3 · Single Leg Seated Calf Raise · 10–15', fields: ['weight', 'reps'] },
          ],
        },
        {
          id: 'arms', title: 'E. Bicep + Tricep Accessory', meta: 'Arms superset · 3 sets · 10–15 Cable Standing Curl · 10–15 Cable Tricep Pushdown · 2 min rest',
          cues: 'Progress loads or reps from last week where possible. Curl: palms facing the ceiling, straight bar attachment if you have one. Pushdown: elbows tucked in by your sides, straight bar attachment.',
          sets: [
            { id: 'bi1', label: 'R1 · Cable Standing Curl · 10–15', fields: ['weight', 'reps'] },
            { id: 'tr1', label: 'R1 · Cable Tricep Pushdown · 10–15', fields: ['weight', 'reps'] },
            { id: 'bi2', label: 'R2 · Cable Standing Curl · 10–15', fields: ['weight', 'reps'] },
            { id: 'tr2', label: 'R2 · Cable Tricep Pushdown · 10–15', fields: ['weight', 'reps'] },
            { id: 'bi3', label: 'R3 · Cable Standing Curl · 10–15', fields: ['weight', 'reps'] },
            { id: 'tr3', label: 'R3 · Cable Tricep Pushdown · 10–15', fields: ['weight', 'reps'] },
          ],
        },
      ],
    },
    w2_thu: {
      name: 'Interval Conditioning · Race Pace',
      modality: true,
      hrCard: 'hard2',
      blocksRun: [
        {
          id: 'pogo', title: 'Pogo Jump Series', meta: '1 set of 1–2 reps · 1–2 full rounds',
          sets: [{ id: 'pogo1', label: 'Pogo jumps', fields: ['notes'] }],
        },
        {
          id: 'wu_run', title: 'Easy Run + Strides', meta: '15 min easy · Z2 HR <139 · 3×20s strides',
          cues: '15 min easy run with some progressive strides to warm up. A stride is a faster run but not an all-out sprint. Option 1 (Run) or Option 2 (Row), not both.',
          sets: [
            { id: 'wu15', label: '15 min easy · Z2 HR <139', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
            { id: 'str1', label: 'Stride 1 · 20s', fields: ['notes'] },
            { id: 'str2', label: 'Stride 2 · 20s', fields: ['notes'] },
            { id: 'str3', label: 'Stride 3 · 20s', fields: ['notes'] },
          ],
        },
        {
          id: 'rpi', title: 'Race Pace Intervals', meta: 'HARD · repeat 8x · 2 min @ race pace · 2 min rest easy jog',
          cues: 'Race pace = what you held for 10 min, now held for 2 min. Oct 15 TT: 2.08 km · 4:49/km · 1.29 mi · 7:45/mi → ~0.41 km / 0.26 mi per 2 min rep.',
          sets: [
            { id: 'i1', label: 'Rep 1 · 2 min @ race pace (~4:49/km · 7:45/mi)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
            { id: 'i2', label: 'Rep 2 · 2 min @ race pace (~4:49/km · 7:45/mi)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
            { id: 'i3', label: 'Rep 3 · 2 min @ race pace (~4:49/km · 7:45/mi)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
            { id: 'i4', label: 'Rep 4 · 2 min @ race pace (~4:49/km · 7:45/mi)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
            { id: 'i5', label: 'Rep 5 · 2 min @ race pace (~4:49/km · 7:45/mi)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
            { id: 'i6', label: 'Rep 6 · 2 min @ race pace (~4:49/km · 7:45/mi)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
            { id: 'i7', label: 'Rep 7 · 2 min @ race pace (~4:49/km · 7:45/mi)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
            { id: 'i8', label: 'Rep 8 · 2 min @ race pace (~4:49/km · 7:45/mi)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          ],
        },
        {
          id: 'cd', title: 'Cool Down', meta: '15 min easy · Z2 HR <139',
          sets: [{ id: 'cd15', label: '15 min easy jog', fields: ['distance', 'avgHr', 'notes'] }],
        },
      ],
      blocksRow: [
        {
          id: 'pogo_r', title: 'Pogo Jump Series', meta: '1 set of 1–2 reps · 1–2 full rounds',
          sets: [{ id: 'pogo_r1', label: 'Pogo jumps', fields: ['notes'] }],
        },
        {
          id: 'wu_r', title: 'Easy Row Warm-up', meta: '10 min easy row · 18–22 s/m',
          cues: 'Can be a Row, Ski or Bike (C2 bike: double the distance). Option 1 (Run) or Option 2 (Row), not both.',
          sets: [{ id: 'rwu10', label: '10 min easy · 18–22 s/m', fields: ['distance', 'avgHr', 'notes'] }],
        },
        {
          id: 'r500', title: '500m Intervals', meta: 'HARD · repeat 8x · 500m @ 2k pace +3s · 2 min rest',
          cues: 'Race pace effort: e.g. if 2k race pace is 1:45/500m, today is 1:48/500m. C2 bike: 1000m.',
          sets: [
            { id: 'r500_1', label: '500m #1 · 2k pace +3s', fields: ['time', 'avgHr', 'rpe', 'notes'] },
            { id: 'r500_2', label: '500m #2 · 2k pace +3s', fields: ['time', 'avgHr', 'rpe', 'notes'] },
            { id: 'r500_3', label: '500m #3 · 2k pace +3s', fields: ['time', 'avgHr', 'rpe', 'notes'] },
            { id: 'r500_4', label: '500m #4 · 2k pace +3s', fields: ['time', 'avgHr', 'rpe', 'notes'] },
            { id: 'r500_5', label: '500m #5 · 2k pace +3s', fields: ['time', 'avgHr', 'rpe', 'notes'] },
            { id: 'r500_6', label: '500m #6 · 2k pace +3s', fields: ['time', 'avgHr', 'rpe', 'notes'] },
            { id: 'r500_7', label: '500m #7 · 2k pace +3s', fields: ['time', 'avgHr', 'rpe', 'notes'] },
            { id: 'r500_8', label: '500m #8 · 2k pace +3s', fields: ['time', 'avgHr', 'rpe', 'notes'] },
          ],
        },
        {
          id: 'cd_r', title: 'Cool Down', meta: '5 min easy',
          sets: [{ id: 'rcd5', label: '5 min easy', fields: ['distance', 'avgHr', 'notes'] }],
        },
      ],
    },
    w2_fri: {
      name: 'Full Body 3 (Deadlift Focused) · optional / usually skipped',
      weightUnit: 'kg',
      blocks: [
        {
          id: 'wu', title: 'Warm up · Circuit', meta: 'Repeat 2x · 1 min Bike Erg · 10–15 DB RDL · 6 Tall Kneeling Around The World Slams',
          cues: 'Optional / usually skipped. DB RDLs: use a load heavy enough to actually warm up your hinge. Tall kneeling ball slams: done with some intensity. Rest as much as you need between rounds.',
          sets: [
            { id: 'wu1', label: 'Round 1 · Bike Erg 1 min · DB RDL 10–15 · Slams x6', fields: ['notes'] },
            { id: 'wu2', label: 'Round 2 · Bike Erg 1 min · DB RDL 10–15 · Slams x6', fields: ['notes'] },
          ],
        },
        {
          id: 'dl', title: 'A. Deadlift', meta: '3 sets x 5 reps Deficit Barbell Deadlift · 2 min rest · RPE 6/7',
          cues: 'Make sure you are not touching and going here. Use a 20kg plate as a deficit. Rest as much as you need between sets.',
          sets: [
            { id: 'dl1', label: 'Set 1 · 5 reps', fields: ['weight', 'reps', 'rpe'] },
            { id: 'dl2', label: 'Set 2 · 5 reps', fields: ['weight', 'reps', 'rpe'] },
            { id: 'dl3', label: 'Set 3 · 5 reps', fields: ['weight', 'reps', 'rpe'] },
          ],
        },
        {
          id: 'bp', title: 'B. Bench Press', meta: 'Bench Maintenance · 4 sets x 5 reps Barbell Bench Press · 2 min rest · RPE 6/7',
          cues: 'Same as last week, so progress loads from last week on one set or across multiple sets. Goal is to maintain technical efficiency during this phase without pushing the bench hard. Aim for similar or the same load across all sets.',
          sets: [
            { id: 'bp1', label: 'Set 1 · 5 reps', fields: ['weight', 'reps', 'rpe'] },
            { id: 'bp2', label: 'Set 2 · 5 reps', fields: ['weight', 'reps', 'rpe'] },
            { id: 'bp3', label: 'Set 3 · 5 reps', fields: ['weight', 'reps', 'rpe'] },
            { id: 'bp4', label: 'Set 4 · 5 reps', fields: ['weight', 'reps', 'rpe'] },
          ],
        },
        {
          id: 'qg', title: 'C. Quad + Glute Accessory', meta: 'Squat Accessory · 3 sets x 8–10 reps Machine Leg Press · 2 min rest · 0–1 RIR',
          cues: 'Same as last week, progress loads or reps. Feet around squat stance width. Hit similar depth to your squat. No leg press: barbell front squat instead.',
          sets: [
            { id: 'lp1', label: 'Set 1 · 8–10 reps', fields: ['weight', 'reps', 'rpe'] },
            { id: 'lp2', label: 'Set 2 · 8–10 reps', fields: ['weight', 'reps', 'rpe'] },
            { id: 'lp3', label: 'Set 3 · 8–10 reps', fields: ['weight', 'reps', 'rpe'] },
          ],
        },
        {
          id: 'ubd', title: 'D. Upper Back + Delt Accessory', meta: 'Superset · 3 sets · 8–12 Plate Loaded Chest Supported Row · 10–15 DB Seated Lateral Raise · 2 min rest · 0–1 RIR',
          cues: 'Same as last week, progress loads or reps. Chest supported row: hands and elbows around 45°, big reach at the bottom, drive elbows back behind the body at the top, machine row if possible. Seated lateral raise: knuckles facing the ceiling, arms out and away from you.',
          sets: [
            { id: 'csr1', label: 'R1 · Chest Supported Row · 8–12', fields: ['weight', 'reps', 'rpe'] },
            { id: 'lat1', label: 'R1 · DB Seated Lateral Raise · 10–15', fields: ['weight', 'reps'] },
            { id: 'csr2', label: 'R2 · Chest Supported Row · 8–12', fields: ['weight', 'reps', 'rpe'] },
            { id: 'lat2', label: 'R2 · DB Seated Lateral Raise · 10–15', fields: ['weight', 'reps'] },
            { id: 'csr3', label: 'R3 · Chest Supported Row · 8–12', fields: ['weight', 'reps', 'rpe'] },
            { id: 'lat3', label: 'R3 · DB Seated Lateral Raise · 10–15', fields: ['weight', 'reps'] },
          ],
        },
        {
          id: 'fin', title: 'E. Arms + Abs', meta: '3 rounds · 10–15 Cable Crossover Tricep Extensions · 10–15 Barbell Curls · 5–20 Roll Out · 2 min rest · 0–1 RIR',
          cues: 'Same as last week, progress loads or reps. Tricep extension: cuffs if you have them, fully straighten the arm at the bottom. Curl: supinated grip (palms up). Ab wheel roll out: start on the knees, progress to standing if able (very hard); a band around the waist tied behind you can assist. No ab wheel: short bar or EZ bar.',
          sets: [
            { id: 'tri1', label: 'R1 · Cable Crossover Tricep Ext · 10–15', fields: ['weight', 'reps'] },
            { id: 'bbc1', label: 'R1 · Barbell Curl · 10–15', fields: ['weight', 'reps'] },
            { id: 'ro1', label: 'R1 · Roll Out · 5–20', fields: ['reps', 'notes'] },
            { id: 'tri2', label: 'R2 · Cable Crossover Tricep Ext · 10–15', fields: ['weight', 'reps'] },
            { id: 'bbc2', label: 'R2 · Barbell Curl · 10–15', fields: ['weight', 'reps'] },
            { id: 'ro2', label: 'R2 · Roll Out · 5–20', fields: ['reps', 'notes'] },
            { id: 'tri3', label: 'R3 · Cable Crossover Tricep Ext · 10–15', fields: ['weight', 'reps'] },
            { id: 'bbc3', label: 'R3 · Barbell Curl · 10–15', fields: ['weight', 'reps'] },
            { id: 'ro3', label: 'R3 · Roll Out · 5–20', fields: ['reps', 'notes'] },
          ],
        },
      ],
    },
    w2_sat: {
      name: 'Tempo Conditioning',
      modality: true,
      hrCard: 'tempo',
      blocksRun: [
        {
          id: 'pogo', title: 'Pogo Jump Series', meta: '1 set of 1–2 reps · 1–2 full rounds',
          sets: [{ id: 'pogo1', label: 'Pogo jumps', fields: ['notes'] }],
        },
        {
          id: 'wu', title: 'Easy Run Warm-up', meta: '10 min easy · Z2 HR <139',
          cues: 'Option 1 (Run) or Option 2 (Row), not both.',
          sets: [{ id: 'wu10', label: '10 min easy · Z2 HR <139', fields: ['distance', 'avgHr', 'notes'] }],
        },
        {
          id: 'tempo', title: 'Tempo Run', meta: 'MODERATE · repeat 4x · 1 km @ tempo (Z3 HR 139–158, cap 158) · 2 min rest easy jog',
          cues: 'Aim for consistency across sets; choice of 3–4 sets.',
          sets: [
            { id: 't1', label: 'Tempo 1 · 1 km / 0.62 mi · HR 139–158', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
            { id: 'tr1', label: 'Easy jog 2 min', fields: ['notes'] },
            { id: 't2', label: 'Tempo 2 · 1 km / 0.62 mi · HR 139–158', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
            { id: 'tr2', label: 'Easy jog 2 min', fields: ['notes'] },
            { id: 't3', label: 'Tempo 3 · 1 km / 0.62 mi · HR 139–158', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
            { id: 'tr3', label: 'Easy jog 2 min', fields: ['notes'] },
            { id: 't4', label: 'Tempo 4 · 1 km / 0.62 mi · HR 139–158 (optional)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          ],
        },
        {
          id: 'cd', title: 'Cool Down', meta: '5 min easy · Z2 HR <139',
          sets: [{ id: 'cd5', label: '5 min cool down', fields: ['distance', 'avgHr', 'notes'] }],
        },
      ],
      blocksRow: [
        {
          id: 'pogo_r', title: 'Pogo Jump Series', meta: '1 set of 1–2 reps · 1–2 full rounds',
          sets: [{ id: 'pogo_r1', label: 'Pogo jumps', fields: ['notes'] }],
        },
        {
          id: 'wu_r', title: 'Easy Row Warm-up', meta: '10 min easy row · 18–20 s/m',
          cues: 'Option 1 (Run) or Option 2 (Row), not both.',
          sets: [{ id: 'rwu10', label: '10 min easy · 18–20 s/m', fields: ['distance', 'avgHr', 'notes'] }],
        },
        {
          id: 'tempo_r', title: 'Tempo Row', meta: 'MODERATE · repeat 4x · 1.5 km row @ tempo 20–24 s/m · HR 139–158 (cap 158) · 2 min rest',
          cues: 'Aim for consistency across sets; choice of 3–4 sets.',
          sets: [
            { id: 'rt1', label: 'Tempo 1 · 1.5 km · 20–24 s/m', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
            { id: 'rtr1', label: 'Rest 2 min', fields: ['notes'] },
            { id: 'rt2', label: 'Tempo 2 · 1.5 km · 20–24 s/m', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
            { id: 'rtr2', label: 'Rest 2 min', fields: ['notes'] },
            { id: 'rt3', label: 'Tempo 3 · 1.5 km · 20–24 s/m', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
            { id: 'rtr3', label: 'Rest 2 min', fields: ['notes'] },
            { id: 'rt4', label: 'Tempo 4 · 1.5 km · 20–24 s/m (optional)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          ],
        },
        {
          id: 'cd_r', title: 'Cool Down', meta: '5 min easy row · 18–20 s/m',
          sets: [{ id: 'rcd5', label: '5 min easy · 18–20 s/m', fields: ['distance', 'avgHr', 'notes'] }],
        },
      ],
    },
    w2_sun: {
      name: 'Rest Day',
      blocks: [
        {
          id: 'rest', title: 'Rest / Recovery', meta: 'Walk, stretch, sleep — optional notes',
          sets: [{ id: 'rest1', label: 'How you feel', fields: ['notes', 'rpe'] }],
        },
      ],
    },
    sat: {
      name: 'Rest Day',
      blocks: [
        {
          id: 'rest', title: 'Rest / Recovery', meta: 'Walk, stretch, sleep — optional notes',
          sets: [{ id: 'rest1', label: 'How you feel', fields: ['notes', 'rpe'] }],
        },
      ],
    },
  };

  // —— Week 3 sessions ——
  // FB1 / FB2 repeat the Week 2 prescriptions (same block + set ids, so last week's loads prefill); deep-cloned before normalization.
  const cloneSession = sid => JSON.parse(JSON.stringify(SESSIONS[sid]));
  const coreBlock = (note) => ({
    id: 'core', title: 'Added · Core', meta: 'Hanging Knee Raise · 3 sets x 8–12 · added by Terry',
    cues: note,
    sets: [
      { id: 'kr1', label: 'Set 1 · Hanging Knee Raise · 8–12', fields: ['reps', 'notes'] },
      { id: 'kr2', label: 'Set 2 · Hanging Knee Raise · 8–12', fields: ['reps', 'notes'] },
      { id: 'kr3', label: 'Set 3 · Hanging Knee Raise · 8–12', fields: ['reps', 'notes'] },
    ],
  });

  SESSIONS.w3_mon = cloneSession('w2_mon');
  (function () {
    const s = SESSIONS.w3_mon;
    const b = id => s.blocks.find(x => x.id === id);
    b('bs').cues = 'Done 10/26: 4 × 6 @ 100 kg (220 lb) on the Nautilus Freedom Rack (its own 20 kg / 44 lb bar that moves vertically and horizontally, so not directly comparable to a free bar or Smith). RPE not reported. ' + b('bs').cues;
    b('pp').cues = 'Done 10/26: weighted push-up 3 × 10 @ +20 kg (44 lb); no cable available, so the cable seated row was subbed with a DB 3-point bench row 3 × 8 @ 22.7 kg (50 lb) DB. ' + b('pp').cues;
    b('gl').meta = 'Skipped 10/26 (time) · ' + b('gl').meta;
    b('fin').meta = 'Skipped 10/26 (time) · ' + b('fin').meta;
    s.blocks.push(coreBlock('Done 10/26: 3 sets; set 1 = 8 reps, sets 2–3 counts not reported (~8).'));
  })();

  SESSIONS.w3_tue = {
    name: 'Easy Conditioning',
    modality: true,
    hrCard: 'easy3',
    duration: '~45 min',
    blocksRun: [
      {
        id: 'pogo', title: 'Warm up · Pogo Warm Up', meta: '1 set · 1–2 reps Pogo Jump Series',
        cues: 'Take yourself through 1–2 full rounds of the pogo jump series.',
        sets: [{ id: 'pogo1', label: 'Pogo jumps', fields: ['notes'] }],
      },
      {
        id: 'prog', title: 'A. Easy Conditioning (Run Option)', meta: 'Progressive Easy Run · 50 min @ Easy run · continuous, no rest between stages',
        cues: 'Choose Option 1 or Option 2, not both. First 20 min easy; next 20 min comfortable aerobic effort; final 10 min slightly quicker, still conversational. Target: Z2, keep under 139 bpm for the first 40 min; last 10 min may drift slightly but stay conversational and below Z3 (<139). Est. total 6.06 km–6.67 km at 7:30–8:15/km.',
        sets: [
          { id: 'pr1', label: '0–20 min · 20 min easy · HR <139', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          { id: 'pr2', label: '20–40 min · 20 min comfortable aerobic · HR <139', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          { id: 'pr3', label: '40–50 min · 10 min slightly quicker, conversational · HR <139', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
        ],
      },
    ],
    blocksRow: [
      {
        id: 'pogo_r', title: 'Warm up · Pogo Warm Up', meta: '1 set · 1–2 reps Pogo Jump Series',
        cues: 'Take yourself through 1–2 full rounds of the pogo jump series.',
        sets: [{ id: 'pogo_r1', label: 'Pogo jumps', fields: ['notes'] }],
      },
      {
        id: 'easy_row', title: 'B. Warm Up (Row Option)', meta: '10 min Row Erg · easy · 18 s/m',
        cues: 'Choose Option 1 or Option 2, not both.',
        sets: [{ id: 'row10', label: '10 min easy row · 18 s/m', fields: ['distance', 'avgHr', 'rpe', 'notes'] }],
      },
      {
        id: 'base_r', title: 'Base Intervals', meta: 'Repeat 3x continuous · 10 min Row Erg: 4 min @ 18 · 4 min @ 20 · 2 min @ 22 s/m · no rest between stages or rounds',
        sets: [
          { id: 'rb1', label: 'Round 1 · 10 min · 4/4/2 min @ 18/20/22 s/m', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          { id: 'rb2', label: 'Round 2 · 10 min · 4/4/2 min @ 18/20/22 s/m', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          { id: 'rb3', label: 'Round 3 · 10 min · 4/4/2 min @ 18/20/22 s/m', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
        ],
      },
      {
        id: 'cd_r', title: 'Cool Down', meta: '10 min Row Erg · easy · 18 s/m',
        sets: [{ id: 'rcd10', label: '10 min easy row · 18 s/m', fields: ['distance', 'avgHr', 'notes'] }],
      },
    ],
  };

  SESSIONS.w3_thu = {
    name: 'Pace Assessment',
    modality: true,
    hrCard: 'pace3',
    blocksRun: [
      {
        id: 'wu_p', title: 'A. Warm Up (Run Option)', meta: '15 min easy run incl. 3 × 20 s progressive strides · 40 s easy jog after each',
        cues: 'Choose Option 1 or Option 2, not both. Z2, HR under 139 bpm (~7:30–8:15/km · 12:04–13:17/mi). Strides build to about rep pace. Treadmill (1% incline): warm-up 4.5–5.0 mph (7.3–8.0 km/h); strides build 6.0 → ~7.7 mph (9.7 → 12.4 km/h; 10:00 → 7:45/mi, 6:13 → 4:49/km), 40 s jog at ~4.5 mph (7.2 km/h).',
        sets: [
          { id: 'wup15', label: '15 min easy · HR <139', fields: ['distance', 'avgHr', 'notes'] },
          { id: 'strides', label: '3 × 20 s progressive strides', fields: ['notes'] },
        ],
      },
      {
        id: 'p400', title: 'Race Pace Intervals', meta: 'repeat 8x · 400m @ race / test pace · 1:30 easy jog rest',
        cues: 'Test pace 4:49/km (7:45/mi) from the Oct 15 test → each 400m ≈ 1:56. Hold 1:54–1:58; back off if rep 1 is under 1:52. Jog the full 90 s, slowly. Treadmill (1% incline): reps 7.7 mph (12.4 km/h) = 7:45/mi, 4:49/km, ~1:56/rep; band 7.6–7.9 mph (12.2–12.7 km/h) = 7:36–7:54/mi, 4:43–4:55/km, ~1:53–1:58/rep. Recovery jog 4.0–4.5 mph (6.4–7.2 km/h; 13:20–15:00/mi, 8:17–9:19/km). Press the speed change ~5 s before each change. Today (10/29): run the reps by pace, not HR — ignore HR caps on the reps but keep the watch recording. 0% incline is fine at the same speeds; if 7.7 mph feels comfortable by rep 3, nudge to 7.8. Too fast: fall back to 7.3–7.5 mph (11.7–12.1 km/h, ~8:00–8:13/mi, ~4:58–5:06/km, ~2:00–2:02 per 400m) and hold it even across all reps; on a bad day cut to 6 reps.',
        sets: [
          { id: 'p400_1', label: '400m #1 · target ~1:56 (1:54–1:58)', fields: ['time', 'avgHr', 'rpe', 'notes'] },
          { id: 'p400_2', label: '400m #2 · target ~1:56 (1:54–1:58)', fields: ['time', 'avgHr', 'rpe', 'notes'] },
          { id: 'p400_3', label: '400m #3 · target ~1:56 (1:54–1:58)', fields: ['time', 'avgHr', 'rpe', 'notes'] },
          { id: 'p400_4', label: '400m #4 · target ~1:56 (1:54–1:58)', fields: ['time', 'avgHr', 'rpe', 'notes'] },
          { id: 'p400_5', label: '400m #5 · target ~1:56 (1:54–1:58)', fields: ['time', 'avgHr', 'rpe', 'notes'] },
          { id: 'p400_6', label: '400m #6 · target ~1:56 (1:54–1:58)', fields: ['time', 'avgHr', 'rpe', 'notes'] },
          { id: 'p400_7', label: '400m #7 · target ~1:56 (1:54–1:58)', fields: ['time', 'avgHr', 'rpe', 'notes'] },
          { id: 'p400_8', label: '400m #8 · target ~1:56 (1:54–1:58)', fields: ['time', 'avgHr', 'rpe', 'notes'] },
        ],
      },
      {
        id: 'cd_p', title: 'Cool Down', meta: '15 min easy run',
        cues: 'Z2, HR under 139 bpm. Treadmill (1% incline): 4.5–5.0 mph (7.3–8.0 km/h; 12:04–13:17/mi, 7:30–8:15/km).',
        sets: [{ id: 'cdp15', label: '15 min easy · HR <139', fields: ['distance', 'avgHr', 'notes'] }],
      },
    ],
    blocksRow: [
      {
        id: 'easy_row_p', title: 'B. Easy Row (Row Option)', meta: '10 min Row Erg · easy · 18–22 s/m',
        cues: 'Choose Option 1 or Option 2, not both.',
        sets: [{ id: 'rowp10', label: '10 min easy row · 18–22 s/m', fields: ['distance', 'avgHr', 'rpe', 'notes'] }],
      },
      {
        id: 'p500', title: '500m Intervals', meta: 'repeat 8x · 500m @ 2k pace +3s · 1:30 rest',
        cues: 'Rest of the row option (after the intervals) was not visible in the screenshot.',
        sets: [
          { id: 'p500_1', label: '500m #1 · 2k pace +3s', fields: ['time', 'avgHr', 'rpe', 'notes'] },
          { id: 'p500_2', label: '500m #2 · 2k pace +3s', fields: ['time', 'avgHr', 'rpe', 'notes'] },
          { id: 'p500_3', label: '500m #3 · 2k pace +3s', fields: ['time', 'avgHr', 'rpe', 'notes'] },
          { id: 'p500_4', label: '500m #4 · 2k pace +3s', fields: ['time', 'avgHr', 'rpe', 'notes'] },
          { id: 'p500_5', label: '500m #5 · 2k pace +3s', fields: ['time', 'avgHr', 'rpe', 'notes'] },
          { id: 'p500_6', label: '500m #6 · 2k pace +3s', fields: ['time', 'avgHr', 'rpe', 'notes'] },
          { id: 'p500_7', label: '500m #7 · 2k pace +3s', fields: ['time', 'avgHr', 'rpe', 'notes'] },
          { id: 'p500_8', label: '500m #8 · 2k pace +3s', fields: ['time', 'avgHr', 'rpe', 'notes'] },
        ],
      },
    ],
  };

  // Thu 10/29 actuals (Terry): treadmill, 0% incline, run by pace not HR.
  (function () {
    const s = SESSIONS.w3_thu;
    const b = id => s.blocksRun.find(x => x.id === id);
    
    b('wu_p').meta = '✓ Done 10/29 (per plan; details not reported) · ' + b('wu_p').meta;
    b('p400').meta = '✓ Done 10/29 · 6 of 8 reps (stopped at 6 by choice) · ' + b('p400').meta;
    b('p400').cues = 'Done 10/29 on the treadmill at 0% incline, run by pace (not HR): reps 1–4 @ 7.6 mph (12.2 km/h, ~4:54/km · ~7:54/mi, ~1:58 per 400m); reps 5–6 @ 7.7 mph (12.4 km/h, ~4:51/km · ~7:48/mi, ~1:56 per 400m). Reps 7–8 not run (stopped at 6 by choice). Cool-down skipped (left early for an evening event). HR not reported. ' + b('p400').cues;
    b('p400').sets.forEach((set, i) => {
      if (i < 4) set.label += ' · done @ 7.6 mph (~1:58)';
      else if (i < 6) set.label += ' · done @ 7.7 mph (~1:56)';
      else set.label += ' · not run (stopped at 6)';
    });
    b('cd_p').meta = 'Skipped 10/29 (left early for an evening event) · ' + b('cd_p').meta;
  })();

  SESSIONS.w3_wed = cloneSession('w2_wed');
  (function () {
    const s = SESSIONS.w3_wed;
    const b = id => s.blocks.find(x => x.id === id);
    b('sp').meta += ' · start 55 kg (121 lb) → 57.5 kg (127 lb)';
    b('sp').cues = 'Target (based on last week\'s 4×6 @ 52.2 kg / 115 lb): start at 55 kg (121 lb); if 3–4 reps in reserve, go to 57.5 kg (127 lb); 60 kg (132 lb) only on the last set if 57.5 felt easy. 3RM 83.9 kg / 185 lb. ' + b('sp').cues;
    b('qg').meta += ' · 15.9 kg (35 lb) DBs 3×8/leg';
    b('pu').meta += ' · ✓ DONE 10/28';
    b('pu').cues = 'Done 10/28 (all sets): chin-up 3 × 6 bodyweight, strict dip 3 × 10 bodyweight (same as last week). ' + (b('pu').cues || '');
    b('qg').cues = 'Target (based on last week\'s 3×8 @ 13.6 kg / 30 lb DBs): 15.9 kg (35 lb) DBs, 3×8 each leg; push sets 2–3 toward 10 reps if easy. If form breaks before 8, drop to 13.6 kg (30 lb) for 3×10. ' + (b('qg').cues || '');
    b('dc').meta = 'Skipped 10/28 · ' + b('dc').meta + ' · time tip: 60–75 s rest';
    b('arms').meta = 'Skipped 10/28 · ' + b('arms').meta + ' · 0–1 RIR · time tip: 60–75 s rest';
    s.blocks.push(coreBlock('Skipped 10/28.'));
    s.blocks[s.blocks.length - 1].meta = 'Skipped 10/28 · ' + s.blocks[s.blocks.length - 1].meta;
    b('sm').meta = '✓ Done 10/28 · ' + b('sm').meta;
    b('sp').meta += ' · ✓ DONE 10/28 (loads pending)';
    b('sp').cues = 'Done 10/28: all 4 sets; loads not reported yet. ' + b('sp').cues;
    b('qg').meta += ' · ✓ DONE 10/28 (loads pending)';
  })();

  // Week 2 Wed actual (old app history, dated 19 Oct there). Added after the w3 clone so Week 3 doesn't inherit it.
  (function () {
    const sp = SESSIONS.w2_wed.blocks.find(x => x.id === 'sp');
    sp.cues = 'Actual: 4 sets × 6 reps @ 52.2 kg (115 lb) (old app history). ' + sp.cues;
    const qg = SESSIONS.w2_wed.blocks.find(x => x.id === 'qg');
    qg.cues = 'Actual: 3 sets × 8 reps each leg @ 13.6 kg (30 lb) DBs (old app history). ' + (qg.cues || '');
    const pu = SESSIONS.w2_wed.blocks.find(x => x.id === 'pu');
    pu.cues = 'Actual: chin-up 3 × 6 bodyweight, strict dip 3 × 10 bodyweight (Terry 10/28: same as Week 3). ' + (pu.cues || '');
    // Week 1 FB2 (app history dated 14 Oct)
    const qg1 = SESSIONS.tue.blocks.find(x => x.id === 'qg');
    qg1.cues = 'Actual: Deficit DB reverse lunge 3 × 8 each leg @ 9.1 / 11.3 / 13.6 kg (20 / 25 / 30 lb) DBs (old app history). ' + (qg1.cues || '');
  })();

  ['w3_fri', 'w3_sun'].forEach(id => {
    SESSIONS[id] = {
      name: 'Awaiting screenshots',
      blocks: [{
        id: 'tbd', title: 'Session not added yet', meta: 'Added once the coach app screenshot comes in · notes only for now',
        sets: [{ id: 'tbd1', label: 'Notes', fields: ['notes'] }],
      }],
    };
  });

  // Sat 10/31 · Week 3 Tempo Conditioning Day (Marchon app, Terry 10/31). Planned, not done yet; running it outside.
  SESSIONS.w3_sat = {
    name: 'Tempo Conditioning Day',
    modality: true,
    hrCard: 'tempo3',
    tempoTimer: { work: 8, rest: 2, sets: 3 },
    blocksRun: [
      {
        id: 'pogo', title: 'Warm up · Pogo Jump Series', meta: '1–2 rounds',
        cues: 'Take yourself through 1–2 full rounds of the pogo jump series.',
        sets: [{ id: 'pogo1', label: 'Pogo jumps', fields: ['notes'] }],
      },
      {
        id: 'wu', title: 'A. Tempo Conditioning (Run Option) · Easy Run', meta: '10 min easy · Z2 HR 119–138',
        cues: 'Option A (run) is today\'s choice, outside. Easy: 6:50–7:10/km · 11:00–11:30/mi · 5.2–5.5 mph · Zone 2, HR 119–138.',
        sets: [{ id: 'wu10', label: '10 min easy · HR 119–138', fields: ['distance', 'avgHr', 'notes'] }],
      },
      {
        id: 'tempo', title: 'Tempo Run', meta: 'MODERATE · repeat 3x · 8 min @ tempo (Z3 HR 139–158, aim 148–158, cap 158) · 2 min rest easy jog',
        cues: 'Comfortable moderate effort, not a race. Tempo: 5:40–5:55/km · 9:08–9:30/mi · 6.3–6.6 mph · Zone 3, HR 139–158, aim for 148–158, hard cap 158. Jog the 2 min rests easy.',
        sets: [
          { id: 't1', label: 'Tempo 1 · 8 min · HR 148–158 (cap 158)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          { id: 'tr1', label: 'Easy jog 2 min', fields: ['notes'] },
          { id: 't2', label: 'Tempo 2 · 8 min · HR 148–158 (cap 158)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          { id: 'tr2', label: 'Easy jog 2 min', fields: ['notes'] },
          { id: 't3', label: 'Tempo 3 · 8 min · HR 148–158 (cap 158)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
        ],
      },
      {
        id: 'cd', title: 'Cool Down', meta: '10 min easy · Z2 HR 119–138',
        sets: [{ id: 'cd10', label: '10 min easy · HR 119–138', fields: ['distance', 'avgHr', 'notes'] }],
      },
    ],
    blocksRow: [
      {
        id: 'alt_row', title: 'B. Interval Conditioning (Row Option) · alternative', meta: 'Not doing today · Terry is running Option A outside',
        cues: 'Option B is interval conditioning on the rower. Listed as the alternative only; full row details were not captured.',
        sets: [{ id: 'altr1', label: 'Notes', fields: ['notes'] }],
      },
    ],
  };

  // —— Week 4 sessions ——
  // Mon 11/2 · Week 4 Full Body 1 (Squat Focused), from Terry's app screenshot 11/2. Planned, not done yet.
  // Travelling: gym in Irving, TX; drives to Hico ~8:45 AM CT. Same block + set ids as Week 2/3 FB1 so loads prefill.
  SESSIONS.w4_mon = cloneSession('w2_mon');
  (function () {
    const s = SESSIONS.w4_mon;
    const b = id => s.blocks.find(x => x.id === id);
    s.duration = 'Done 11/2 (all blocks) · Irving, TX gym · drive to Hico ~8:45 AM CT';
    b('wu').cues = '1 min Bike Erg · 10/10 Split Stance Leaps (can hold a med ball, or ~10 kg / 22 lb DBs) · 6 reps 90/90 Hip Rotations.';
    const bs = b('bs');
    bs.meta = '4 x 5 Barbell Back Squat · straight sets · 2 min rest · RPE 8 all sets (2 reps in reserve)';
    bs.cues = 'Done 11/2 (all 4 sets): set 1 = 102.1 kg (225 lb) × 5, set 2 = 111.1 kg (245 lb) × 5, set 3 = 120.2 kg (265 lb) × 5 (reps assumed per plan; only the weight was sent); set 4 = 120.2 kg (265 lb) × 5 (same as set 3, per Terry); barefoot (no shoes), free barbell. ' + 'Coach: progress load on one or more sets vs last week; keep effort consistent. Suggested: ~112–116 kg (245–255 lb). Last week (10/26): 4 × 6 @ 100 kg (220 lb) on the Nautilus Freedom Rack (not directly comparable to a free bar); 10/19: 4 × 6 @ 100 kg barefoot (hotel).';
    bs.sets.forEach((x, i) => { x.label = 'Set ' + (i + 1) + ' · 5 reps'; });
    b('pp').cues = 'Done 11/2 (app screenshot): weighted push-up 3 × 12 @ 20 kg (45 lb plate); cable seated row 12 @ 43 kg, 12 @ 54 kg, 12 @ 59.5 kg (95 / 119 / 131 lb) (units assumed kg). ' + 'Superset x3, 2 min rest. Suggested: push-up with a 20 kg / 45 lb plate on the back (10–15); cable seated row 36–41 kg (80–90 lb) (8–12). Row: lat focused, elbow finishes in line with body, neutral grip. Swap: 1-arm DB row.';
    b('gl').meta = 'Done 11/2 · ' + b('gl').meta;
    b('gl').cues = 'Done 11/2: 3 × 12 @ 40.8 kg (90 lb). ' + 'Barbell Hip Thrust 3 x 8–12. Ribs tucked, drive hips high. Smith machine OK. Swap: single-leg DB hip thrust.';
    const fi = s.blocks.findIndex(x => x.id === 'fin');
    s.blocks.splice(fi, 1, {
      id: 'rest_nc', title: 'Remaining blocks not captured', meta: 'Card cut off in the screenshot · notes only',
      cues: 'The rest of the card was not in the screenshot. Log whatever was done here.',
      sets: [{ id: 'rnc1', label: 'Notes', fields: ['notes'] }],
    });
  })();
  // Tue 11/3 · Week 4 Easy Conditioning. DONE — Garmin treadmill run, Houston hotel evening.
  SESSIONS.w4_tue = cloneSession('w3_tue');
  (function () {
    const s = SESSIONS.w4_tue;
    s.duration = 'Done 11/3 · treadmill · Houston hotel (evening) · 6.64 km / 4.12 mi · 51:13 · HR 139/154 · G 24958648508';
    const br = id => (s.blocksRun || []).find(x => x.id === id);
    const prog = br('prog');
    if (prog) {
      prog.meta = '✓ Done 11/3 (Garmin) · Progressive Easy Run · 51:13 · 6.64 km';
      prog.cues = 'Done 11/3 treadmill (Houston hotel, start 18:37 local): 6.64 km / 4.12 mi in 51:13 (moving ~49:56). Avg pace 7:43/km · 12:25/mi · 4.83 mph. HR 139 avg / 154 max. Zones: Z1 0:43 · Z2 18:04 · Z3 32:24 · Z4/Z5 0. Slightly hot vs easy Z2 (<139) — most time in Z3. Lap km paces ~7:40 / 7:32 / 7:39 / 7:39 / 7:38 / 7:22 + 0.63 km. Garmin 24958648508.';
      prog.sets.forEach((set, i) => { set.label += ' · done (session totals on block)'; });
    }
  })();
  // Wed 11/4 · Week 4 Full Body 2 (Press Focused). PARTIAL: Houston downtown gym (travel), cut short by a ~20-min work call.
  SESSIONS.w4_wed = cloneSession('w2_wed');
  (function () {
    const s = SESSIONS.w4_wed;
    const b = id => s.blocks.find(x => x.id === id);
    s.duration = 'Done 11/4 (partial: warm-up, A, B) · Houston downtown gym · 41:40 · HR 88/132 · cut short by a ~20-min work call · G 24970365391';
    b('sm').meta = '✓ Done 11/4 · ' + b('sm').meta;
    b('sp').meta += ' · ✓ DONE 11/4 (substitute; sets/reps not reported)';
    b('sp').cues = 'Done 11/4 (substitute, not a barbell strict press): standing press on a Precor functional trainer (cable/pulley rack) with a straight bar, 100 lb (~45.4 kg) per side (~200 lb / 90.7 kg of cable stack). Needs a lot of stabilization; not comparable to a barbell strict press, so not a strict press progression. Sets/reps not reported (planned 4 × 6). Last barbell: 4 × 6 @ 52.2 kg (115 lb) (Week 2). ' + 'Make sure the bar touches the collarbone with each rep. Aim to hit similar loads across all sets or aim to increase from set to set.';
    b('qg').meta += ' · ✓ DONE 11/4 (substitute: flat DB reverse lunge, 13.6 kg / 30 lb DBs × 8/leg; sets not reported)';
    b('qg').cues = 'Done 11/4 (substitute): DB reverse lunge on flat ground (no deficit; no plates in the gym), sets of 8 each leg with 13.6 kg (30 lb) DBs. Number of sets not reported (planned 3). ' + 'Allow both the knee and the hip to bend equally. Use straps if you have access.';
    b('pu').meta = 'Skipped 11/4 · ' + b('pu').meta;
    b('pu').cues = 'Skipped 11/4 (session cut short by a work call). Last week: chin-up 3 × 6 bodyweight, strict dip 3 × 10 bodyweight.';
    b('dc').meta = 'Skipped 11/4 · ' + b('dc').meta;
    b('arms').meta = 'Skipped 11/4 · ' + b('arms').meta;
    s.blocks.push(coreBlock('Skipped 11/4.'));
    s.blocks[s.blocks.length - 1].meta = 'Skipped 11/4 · ' + s.blocks[s.blocks.length - 1].meta;
  })();

  // Fri 11/6 · Week 4 Interval Conditioning (Run Option). Moved onto Friday (normally rest) because of travel.
  // Mexico (Punta de Mita / wedding trip); likely treadmill (mph reported). PARTIAL: warm-up + 2 of 4 rounds.
  SESSIONS.w4_fri = {
    name: 'Interval Conditioning',
    modality: true,
    hrCard: 'hard2',
    duration: 'Done 11/6 (partial: WU + 2 of 4 rounds) · Mexico · Terry 2.95 mi @ 7.6/7.7/7.8 · Garmin 4.17 km / 2.59 mi · 32:29 · HR 159/200 · G 24988351388',
    blocksRun: [
      {
        id: 'wu_i', title: 'A. Warm Up (Run Option)', meta: '✓ Done 11/6 · 15 min easy run with 3 × 20 s progressive strides',
        cues: 'Garmin laps 1–2 (~11:28, 1.65 km, HR ~133–135) look like the warm-up; Terry included WU in his 2.95 mi total. Test pace baseline (Oct 15 TT): 4:49/km (7:45/mi).',
        sets: [
          { id: 'wui15', label: '15 min easy + 3 × 20 s strides · done (details not broken out)', fields: ['distance', 'avgHr', 'notes'] },
        ],
      },
      {
        id: 'prog', title: 'Progressive Interval Rounds', meta: '✓ Done 11/6 · 2 of 4 rounds · planned: 4 rounds of [3 min @ test+5 s/km / 1:30 / 2 min @ test / 1:30 / 1 min @ test to −5 s/km / 1:30]',
        cues: 'Targets from Oct 15 test pace 4:49/km: 4:54 / 4:49 / 4:44–4:49/km. Done 11/6 (chat): each progressive triad at 7.6 / 7.7 / 7.8 mph (~4:54 / ~4:50 / ~4:47/km · ~7:54 / ~7:48 / ~7:42/mi) — on target. Raw "7.6 .7,.7 .8"; stray extra ".7" flagged ambiguous. 1:30 recoveries walked. Rounds 3–4 + CD not done. Terry total 2.95 mi / 4.75 km; Garmin 24988351388: 4.17 km / 2.59 mi in 32:29 (moving 27:05), HR 159/200, zones Z2 11:46 · Z3 4:30 · Z4 7:05 · Z5 9:05. Watch distance below Terry\'s treadmill figure (common GPS-vs-belt gap). Garmin lap map: WU laps 1–2; R1 = 3:00/1:30/2:00/1:30/1:00/1:30; R2 = same pattern; then stop.',
        sets: [
          { id: 'r1a', label: 'R1 · 3 min @ test+5 s/km · done @ 7.6 mph (~4:54/km · ~7:54/mi)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          { id: 'r1j1', label: 'R1 · 1:30 recovery · walked', fields: ['notes'] },
          { id: 'r1b', label: 'R1 · 2 min @ test pace · done @ 7.7 mph (~4:50/km · ~7:48/mi)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          { id: 'r1j2', label: 'R1 · 1:30 recovery · walked', fields: ['notes'] },
          { id: 'r1c', label: 'R1 · 1 min @ test to −5 s/km · done @ 7.8 mph (~4:47/km · ~7:42/mi)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          { id: 'r1j3', label: 'R1 · 1:30 recovery · walked', fields: ['notes'] },
          { id: 'r2a', label: 'R2 · 3 min @ test+5 s/km · done @ 7.6 mph (~4:54/km · ~7:54/mi)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          { id: 'r2j1', label: 'R2 · 1:30 recovery · walked', fields: ['notes'] },
          { id: 'r2b', label: 'R2 · 2 min @ test pace · done @ 7.7 mph (~4:50/km · ~7:48/mi)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          { id: 'r2j2', label: 'R2 · 1:30 recovery · walked', fields: ['notes'] },
          { id: 'r2c', label: 'R2 · 1 min @ test to −5 s/km · done @ 7.8 mph (~4:47/km · ~7:42/mi)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          { id: 'r2j3', label: 'R2 · 1:30 recovery · walked', fields: ['notes'] },
          { id: 'r3a', label: 'R3 · 3 min · not done', fields: ['notes'] },
          { id: 'r3b', label: 'R3 · 2 min · not done', fields: ['notes'] },
          { id: 'r3c', label: 'R3 · 1 min · not done', fields: ['notes'] },
          { id: 'r4a', label: 'R4 · 3 min · not done', fields: ['notes'] },
          { id: 'r4b', label: 'R4 · 2 min · not done', fields: ['notes'] },
          { id: 'r4c', label: 'R4 · 1 min · not done', fields: ['notes'] },
        ],
      },
      {
        id: 'cd_i', title: 'Cool Down', meta: 'Not done 11/6 · 10 min easy run (planned)',
        cues: 'Not reported; treated as not done. Session stopped after round 2.',
        sets: [{ id: 'cdi10', label: '10 min easy · not done', fields: ['distance', 'avgHr', 'notes'] }],
      },
    ],
    blocksRow: [
      {
        id: 'alt_row_i', title: 'B. Interval Conditioning (Row Option) · alternative', meta: 'Not doing today · Terry ran Option A',
        cues: 'Row option not used.',
        sets: [{ id: 'altri1', label: 'Notes', fields: ['notes'] }],
      },
    ],
  };


  // Sat 11/7 · Week 4. Wedding day in Mexico — no session logged.
  SESSIONS.w4_sat = {
    name: 'No session (wedding)',
    blocks: [{
      id: 'rest', title: 'Rest / wedding day', meta: 'No session logged · wedding in Mexico (Punta de Mita)',
      cues: 'Sat 11/7: wedding day. Nothing logged.',
      sets: [{ id: 'rest1', label: 'Notes', fields: ['notes'] }],
    }],
  };
  // Sun 11/8 · Week 4 Tempo Conditioning Day. Planned / in progress tonight at home (California, back from Mexico).
  SESSIONS.w4_sun = {
    name: 'Tempo Conditioning Day',
    modality: true,
    hrCard: 'tempo3',
    duration: 'Done 11/8 · home (CA) · Garmin 8.14 km · 55:42 · HR 145/160 · G 25015230551',
    blocksRun: [
      {
        id: 'pogo', title: 'Warm up · Pogo Jump Series', meta: '1–2 rounds',
        cues: 'Take yourself through 1–2 full rounds of the pogo jump series.',
        sets: [{ id: 'pogo1', label: 'Pogo jumps', fields: ['notes'] }],
      },
      {
        id: 'wu', title: 'A. Tempo Conditioning (Run Option) · Easy Run', meta: '10 min easy · Z2 HR 119–138',
        cues: 'Easy opener before the tempo reps. Z2, conversational.',
        sets: [{ id: 'wu10', label: '10 min easy · HR 119–138', fields: ['distance', 'avgHr', 'notes'] }],
      },
      {
        id: 'tempo', title: 'Tempo Reps', meta: 'MODERATE · 1 km · 1.5 km · 1.5 km · 1 km (5 km tempo total) · 90 s easy jog between · suggested 5:25–5:40/km · HR ~140–155 (Z3)',
        cues: 'Coach: comfortable moderate effort — aerobic and controlled, not threshold. Settle into a sustainable pace for the longer middle reps and keep the same effort on the final km. Leaderboard records average pace over the 5 km of tempo only (not WU/CD). Suggested: 5:25–5:40/km at HR around 140–155 (Z3).',
        sets: [
          { id: 't1', label: 'Tempo 1 · 1 km · 5:25–5:40/km · HR 140–155', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          { id: 'tr1', label: 'Easy jog 90 s', fields: ['notes'] },
          { id: 't2', label: 'Tempo 2 · 1.5 km · 5:25–5:40/km · HR 140–155', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          { id: 'tr2', label: 'Easy jog 90 s', fields: ['notes'] },
          { id: 't3', label: 'Tempo 3 · 1.5 km · 5:25–5:40/km · HR 140–155', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          { id: 'tr3', label: 'Easy jog 90 s', fields: ['notes'] },
          { id: 't4', label: 'Tempo 4 · 1 km · 5:25–5:40/km · HR 140–155', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
        ],
      },
      {
        id: 'cd', title: 'Cool Down', meta: '10 min easy · Z2 HR 119–138',
        sets: [{ id: 'cd10', label: '10 min easy · HR 119–138', fields: ['distance', 'avgHr', 'notes'] }],
      },
    ],
    blocksRow: [
      {
        id: 'alt_row', title: 'B. Tempo / Interval Conditioning (Row Option) · alternative', meta: 'Choose one, not both · row details not expanded (run is tonight\'s choice)',
        cues: 'A row option exists on the card. Terry is running Option A at home tonight.',
        sets: [{ id: 'altr1', label: 'Notes', fields: ['notes'] }],
      },
    ],
  };

  ['w4_thu'].forEach(id => {
    SESSIONS[id] = {
      name: 'Awaiting screenshots',
      blocks: [{
        id: 'tbd', title: 'Session not added yet', meta: 'Added once the coach app screenshot comes in · notes only for now',
        sets: [{ id: 'tbd1', label: 'Notes', fields: ['notes'] }],
      }],
    };
  });

  // —— Week 5 sessions ——
  // Mon 11/9 · Week 5 Full Body 1 (Squat Focused). Planned, from a low-res Marchon screenshot transcription.
  // Coach notes not transcribed. Likely apartment gym / Nautilus Freedom Rack. Garmin: no 11/9 strength activity yet.
  SESSIONS.w5_mon = cloneSession('w2_mon');
  (function () {
    const s = SESSIONS.w5_mon;
    const b = id => s.blocks.find(x => x.id === id);
    s.duration = 'Done 11/9 evening · squat 4 × 4 @ 124.7 kg · B 3/5 supersets · C/D skipped · Garmin 55:23 · HR 93/140 · G 25026807221';
    const wu = b('wu');
    wu.meta = 'Circuit · repeat 2x · 1:00 Bike Erg · 10/10 Split Stance Lunges · 6/6 90/90 Hip Rotations';
    wu.cues = 'Repeat 2x: 1:00 Bike Erg · 10/10 Split Stance Lunges · 6/6 90/90 Hip Rotations. Coach notes: not transcribed (low-res screenshot).';
    wu.sets.forEach((x, i) => { x.label = 'Round ' + (i + 1) + ' · Bike Erg 1:00 · Lunges 10/10 · 90/90 6/6'; });
    const bs = b('bs');
    bs.meta = 'Done 11/9 · 4 × 4 @ 124.7 kg (275 lb) · RPE 8 · 3 min rest · Freedom Rack';
    bs.cues = 'Done 11/9 (Terry: all 4 sets): 4 × 4 @ 124.7 kg (275 lb) on the Nautilus Freedom Rack (built-in 44 lb / 20 kg bar counted), RPE 8. Last free-bar squat (Mon 11/2, Irving, barefoot): 102.1 / 111.1 / 120.2 / 120.2 kg (225 / 245 / 265 / 265 lb) × 5 — not comparable. Last Freedom Rack squat (Mon 10/26): 4 × 6 @ 100 kg (220 lb). Coach notes: not transcribed.';
    bs.sets.forEach((x, i) => { x.label = 'Set ' + (i + 1) + ' · 4 reps · done 124.7 kg (275 lb) · Freedom Rack (44 lb bar counted) · RPE 8'; });
    const pp = b('pp');
    pp.meta = 'Done 11/9 · 3 of 5 planned supersets · Weighted Push Up 3 × 10 @ +20 kg (44 lb) · Cable Seated Row 3 × 10 @ 38.6 kg (85 lb)';
    pp.cues = 'Done 11/9 (screenshot): weighted push-up 3 × 10 @ +20 kg (44 lb) added load; cable seated row 3 × 10 @ 38.6 kg (85 lb) — this confirms the 85 lb Terry asked about mid-session. Planned 5 rounds; stopped after 3. Sets 4–5 not done.';
    pp.sets.push(
      { id: 'pu4', label: 'Weighted Push Up 4 · 10–15', fields: ['weight', 'reps', 'rpe'] },
      { id: 'csr4', label: 'Cable Seated Row 4 · 8–12', fields: ['weight', 'reps', 'rpe'] },
      { id: 'pu5', label: 'Weighted Push Up 5 · 10–15', fields: ['weight', 'reps', 'rpe'] },
      { id: 'csr5', label: 'Cable Seated Row 5 · 8–12', fields: ['weight', 'reps', 'rpe'] }
    );
    const gl = b('gl');
    gl.meta = 'Skipped 11/9 · Barbell Hip Thrust · 3 × 8–12 · 2 min rest';
    gl.cues = 'Skipped 11/9: session stopped after the push-up/row superset. Last hip thrust (Mon 11/2): 3 × 12 @ 40.8 kg (90 lb).';
    const fin = b('fin');
    fin.meta = 'Skipped 11/9 · Arms + Abs · repeat 3x';
    fin.cues = 'Skipped 11/9: EZ bar preacher curl, cable straight-bar pushdown and rope cable crunch not done — session stopped after the push-up/row superset.';
    fin.sets.forEach(x => {
      x.label = x.label.replace('Ez Bar Preacher Curl', 'EZ Bar Preacher Curl').replace('Cable Rope Push Down', 'Cable Straight-Bar Pushdown');
    });
    pp.sets.forEach((x) => {
      if (/[123]/.test(x.id.slice(-1)) && x.id.startsWith('pu')) x.label = x.id.replace('pu', 'Weighted Push Up ') + ' · done 10 @ +20 kg (44 lb)';
      if (/[123]/.test(x.id.slice(-1)) && x.id.startsWith('csr')) x.label = x.id.replace('csr', 'Cable Seated Row ') + ' · done 10 @ 38.6 kg (85 lb)';
      if (/[45]/.test(x.id.slice(-1))) x.label += ' · not done (stopped after 3)';
    });
  })();

  // Tue 11/10 · Week 5 Easy Conditioning Day. Done, shortened (~30 min vs ~60 min plan).
  SESSIONS.w5_tue = {
    name: 'Easy Conditioning',
    modality: true,
    hrCard: 'easy3',
    duration: 'Done 11/10 (shortened vs ~60 min plan) · treadmill · 30:02 · HR 136/154 · no distance on Garmin · G 25038455131',
    blocksRun: [
      {
        id: 'pogo', title: 'Warm up · Pogo Jump Series', meta: 'Not on Garmin · 1 set · 1–2 full rounds',
        cues: 'Pogo not recorded on Garmin (common — the watch activity starts with the run). Planned: 1–2 full rounds of the pogo jump series.',
        sets: [{ id: 'pogo1', label: 'Pogo jumps · 1–2 full rounds · not on Garmin', fields: ['notes'] }],
      },
      {
        id: 'easy', title: 'A. Easy Conditioning (Run Option)', meta: '✓ Done 11/10 (shortened) · 30:02 · 2 of 4 rounds · no distance on Garmin',
        cues: 'Done 11/10 evening treadmill (reported; start 19:09 PT). Shortened vs the ~60 min plan: 10 min easy + 2 of 4 (8 min base + 2 min quicker) rounds; rounds 3–4 and the 10 min easy cool-down not done. Garmin 25038455131 saved as indoor_cardio titled “Hybrid: Tempo Conditioning Day -” (watch workout name), but the structured steps match this Easy session (10′ + 8′ + 2′ + 8′ + 2′), then he stopped at the start of base 3. Timer 30:02, elapsed 34:25 (includes a ~4:23 pause in the second 8 min base). Distance 0.00 km — no treadmill-estimated distance, so no pace (min/km, min/mi, mph, or km/h). HR 136 avg / 154 max (ANT+ chest strap). 372 kcal. Zones from samples on Garmin-set ranges (Z1 100–118, Z2 119–138, Z3 139–158, Z4 159–178, Z5 179+): below 100 0:24 · Z1 2:05 · Z2 11:26 · Z3 16:09 · Z4/Z5 0. Meal Prep called it ~30 min of Z2; avg 136 is at the top of Z2, but most time was Z3. Splits: 10′ easy HR 123/135; base 1 HR 140/145; quicker 1 HR 146/151 (on target; Garmin tagged the 2′ steps as REST); base 2 HR 144/154 with a mid-block dip and ~4:23 pause; quicker 2 HR 150/154 (at/slightly over the ~150 cap).',
        sets: [
          { id: 'wu10', label: '10 min easy · done · 10:00 · HR 123 avg / 135 max', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          { id: 'b1', label: 'Base 1 · done · 8:00 · HR 140 avg / 145 max', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          { id: 'q1', label: 'Quicker 1 · done · 2:00 · HR 146 avg / 151 max (high 140s, max just over ~150)', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          { id: 'b2', label: 'Base 2 · done · 8:00 recorded + ~4:23 pause · HR 144 avg / 154 max (mid-block dip)', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          { id: 'q2', label: 'Quicker 2 · done · 2:00 · HR 150 avg / 154 max (at/slightly over the ~150 cap)', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          { id: 'b3', label: 'Base 3 · not done (stopped after 2 of 4 rounds)', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          { id: 'q3', label: 'Quicker 3 · not done (stopped after 2 of 4 rounds)', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          { id: 'b4', label: 'Base 4 · not done (stopped after 2 of 4 rounds)', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          { id: 'q4', label: 'Quicker 4 · not done (stopped after 2 of 4 rounds)', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          { id: 'cd10', label: '10 min easy cool-down · not done', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
        ],
      },
    ],
    blocksRow: [
      {
        id: 'pogo_r', title: 'Warm up · Pogo Jump Series', meta: '1 set · 1–2 full rounds',
        cues: 'Take yourself through 1–2 full rounds of the pogo jump series.',
        sets: [{ id: 'pogo_r1', label: 'Pogo jumps · 1–2 full rounds', fields: ['notes'] }],
      },
      {
        id: 'alt_row', title: 'B. Easy Conditioning (Row Option) · alternative', meta: 'Choose one, not both · row details not on this card update',
        cues: 'A row option exists. Choose the run or the row, not both. Row structure was not in this update.',
        sets: [{ id: 'altr1', label: 'Notes', fields: ['notes'] }],
      },
    ],
  };


  // Wed 11/11 · Week 5 Full Body 2 (Press Focused). Planned, from the Marchon app screenshot (Terry 11/10). ~45 min. Likely Bakar Fitness UCSF (open regular hours 6 AM–9 PM on Veterans Day).
  SESSIONS.w5_wed = cloneSession('w2_wed');
  (function () {
    const s = SESSIONS.w5_wed;
    const b = id => s.blocks.find(x => x.id === id);
    s.duration = 'Done 11/11 morning · Garmin strength 42:44 (moving 21:35) · HR 103 avg / 162 max · <100 23:18 · Z1 10:48 · Z2 5:42 · Z3 2:48 · Z4 0:06 (Terry zones) · 306 kcal · G 25044757421 · loads not recorded by Garmin';
    const sm = b('sm');
    sm.meta = 'Circuit · repeat 2x · 1 min Ski Erg · 5/5 KB Arm Bar · 10–15 Cable Face Pull · 2 min rest between rounds';
    sm.cues = 'KB Arm Bar: 5 reps on each arm; focus on reaching to the ceiling on each arm. Cable Face Pull: can use a band if this is easier. Rest as much as you need between rounds.';
    const sp = b('sp');
    sp.meta = '4 sets × 4 reps Barbell Strict Press · RPE 8 all sets (around 2 RIR) · at least 2 min rest · suggested start 65.8 kg (145 lb)';
    sp.cues = 'Coach (Marchon card): 4 × 4 @ RPE 8 (around 2 reps in reserve). Reps are lower this week, so try to progress the load on one set or across multiple sets compared with last week. Keep loads close together across the four working sets; small increases are fine if technique stays consistent and you stay at RPE 8. Touch the bar to the collarbone on each rep, keep a strong brace and press without leg drive. Rest at least 2 minutes between sets and take longer if needed to maintain quality. Suggested loads (not on the Marchon card): warm-ups 43.1 kg (95 lb) × 5, 52.2 kg (115 lb) × 3, 61.2 kg (135 lb) × 2; work sets start at 65.8 kg (145 lb); go to 68–70.3 kg (150–155 lb) if set 1 leaves 3+ RIR. 3RM 83.9 kg (185 lb). Last barbell: 4 × 6 @ 52.2 kg (115 lb) on 10/21 (Week 2). Week 3 (10/28) was done but loads were not reported. Week 4 (11/4) was a Precor cable standing-press substitute — not comparable, not a strict-press progression.';
    sp.sets.forEach((x, i) => { x.label = 'Set ' + (i + 1) + ' · 4 reps · RPE 8 · suggested start 65.8 kg (145 lb)'; });
    const qg = b('qg');
    qg.meta = '3 sets × 8–10 reps each leg Deficit DB Reverse Lunge · 2 min rest · 0–1 RIR · suggested 15.9 kg (35 lb) DBs · final week at this rep range';
    qg.cues = 'Coach (Marchon card): 0–1 RIR. Use a 20 kg plate or something to raise the front leg. Final week at this rep range before reps lower, so push reps as much as possible. Allow both the knee and the hip to bend equally. Use straps if you have access to them. 8–10 on each leg. 2 min rest programmed but rest as much as you need between sets. Options: can use a Smith machine or a barbell instead if you feel more comfortable with them. Suggested load (not on the Marchon card): 15.9 kg (35 lb) DBs. Last deficit lunge logged: Week 2 (10/21) 3 × 8/leg @ 13.6 kg (30 lb) DBs. Week 3 (10/28) was done but loads were not reported (target then was 15.9 kg). Week 4 (11/4) was a flat-ground substitute (no deficit) @ 13.6 kg DBs — not the deficit variation.';
    qg.sets.forEach((x, i) => { x.label = 'Set ' + (i + 1) + ' · 8–10 each leg · 0–1 RIR · suggested 15.9 kg (35 lb) DBs'; });
    const pu = b('pu');
    pu.meta = 'Superset × 3 · 6–10 Chin Up + 6–10 Strict Dip · 0–1 RIR · 2 min rest · add weight if possible · final week at this rep range';
    pu.cues = 'Coach (Marchon card): 0–1 RIR. Add weight if you can to either exercise. Final week at this rep range before reps lower, so push reps as much as possible. Chin-up: palms facing you; use straps if you have access; arms fully straight at the bottom and chin over the bar at the top; use a band if you need assistance. Dip: focus on the elbow coming below the line of the shoulder at the bottom; use a band if you need assistance. 2 min programmed but rest as much as you need between sets. Suggested (not on the Marchon card): chin-up bodyweight, aim 7–8; dip bodyweight + 10 kg (22 lb) if 10 bodyweight reps are easy. Last logged (10/28): chin-up 3 × 6 bodyweight, strict dip 3 × 10 bodyweight. Week 4 (11/4) skipped.';
    pu.sets.forEach(x => {
      if (x.id.startsWith('chin')) x.label = x.id.replace('chin', 'R') + ' · Chin Up · 6–10 · 0–1 RIR · suggested BW, aim 7–8';
      if (x.id.startsWith('dip')) x.label = x.id.replace('dip', 'R') + ' · Strict Dip · 6–10 · 0–1 RIR · suggested BW+10 kg if 10 BW are easy';
    });
    const dc = b('dc');
    dc.meta = 'Superset × 3 · 10–15 Single Arm Rear Delt Fly + 10–15 Single Leg Seated Calf Raise · 0–1 RIR · 2 min rest · final week at this rep range';
    dc.cues = 'Coach (Marchon card): 0–1 RIR. Final week at this rep range before reps lower, so push reps as much as possible. Cable rear delt fly: slight bend in the elbow; focus on driving the arm behind the body; use cuffs if you have access to them. Seated calf raise: use a calf machine if you have access to one; if not, a DB or a sandbag on the knee works well. 2 min rest programmed but rest as much as you need between sets.';
    const arms = b('arms');
    arms.meta = 'Superset × 3 · 10–15 Cable Standing Curl + 10–15 Cable Tricep Pushdown · 0–1 RIR · 2 min rest · straight bar · final week at this rep range';
    arms.cues = 'Coach (Marchon card): 0–1 RIR. Final week at this rep range before reps lower, so push reps as much as possible. Cable biceps curl: palms facing the ceiling; use a straight bar attachment if you have one. Cable tricep pushdown: keep elbows tucked in by your sides; use a straight bar attachment. 2 min programmed but rest as much as you need between sets.';
  })();


  // Thu 11/12 · Week 5 Interval Conditioning. Planned. Choose run or row, not both. ~75 min. Test pace from the Oct 15 10-min test (2.08 km): 4:49/km.
  SESSIONS.w5_thu = {
    name: 'Interval Conditioning',
    modality: true,
    hrCard: 'hard2',
    duration: 'Planned · ~75 min · 10 × 600 m @ test pace 4:49/km (about 2:53 / 600 m) · leaderboard = avg pace of the 10 work reps',
    blocksRun: [
      {
        id: 'pogo', title: 'Warm up · Pogo Jump Series', meta: '1–2 full rounds',
        cues: 'Take yourself through 1–2 full rounds of the pogo jump series.',
        sets: [{ id: 'pogo1', label: 'Pogo jumps · 1–2 full rounds', fields: ['notes'] }],
      },
      {
        id: 'wu', title: 'A. Warm Up (Run Option)', meta: '15 min easy run including 3 × 20 s progressive strides with 40 s easy jog after each',
        cues: 'Choose the run or the row, not both. 15 min easy, with 3 × 20 s progressive strides (40 s easy jog after each) built into that 15 min. Outside: easy and conversational. Treadmill (1% incline): warm-up at 9–10 km/h (6:40–6:00/km · 10:44–9:39/mi · 5.6–6.2 mph).',
        sets: [
          { id: 'wu15', label: '15 min easy · includes 3 × 20 s strides', fields: ['distance', 'avgHr', 'notes'] },
          { id: 'str1', label: 'Stride 1 · 20 s progressive · 40 s easy jog', fields: ['notes'] },
          { id: 'str2', label: 'Stride 2 · 20 s progressive · 40 s easy jog', fields: ['notes'] },
          { id: 'str3', label: 'Stride 3 · 20 s progressive · 40 s easy jog', fields: ['notes'] },
        ],
      },
      {
        id: 'reps', title: 'Race Pace Intervals', meta: '10 × 600 m @ test pace + 2 min easy jog · test pace 4:49/km (7:45/mi · 12.5 km/h · 7.7 mph) · about 2:53 per 600 m',
        cues: 'Test pace from the Oct 15 10-min test (2.08 km): 4:49/km (7:45/mi · 12.5 km/h · 7.7 mph), so each 600 m (0.37 mi) is about 2:53. The leaderboard value is the average pace of the 10 work reps only (6,000 m / 3.73 mi total), not including warm-up, jogs, or cool-down. Outside: run the reps by pace and jog easy for the full 2 min. Treadmill (1% incline): reps at 12.5 km/h (the 4:49/km setting; 7.7 mph · 7:45/mi); recovery at about 8 km/h (7:30/km · 12:04/mi · 5.0 mph). Press the speed change about 5 s early, because the belt takes a moment to settle.',
        sets: [
          { id: 'r1', label: 'Rep 1 · 600 m @ test pace · target ~2:53 (4:49/km · 7:45/mi · 12.5 km/h · 7.7 mph)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          { id: 'j1', label: 'Jog 1 · 2 min easy', fields: ['notes'] },
          { id: 'r2', label: 'Rep 2 · 600 m @ test pace · target ~2:53 (4:49/km · 7:45/mi · 12.5 km/h · 7.7 mph)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          { id: 'j2', label: 'Jog 2 · 2 min easy', fields: ['notes'] },
          { id: 'r3', label: 'Rep 3 · 600 m @ test pace · target ~2:53 (4:49/km · 7:45/mi · 12.5 km/h · 7.7 mph)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          { id: 'j3', label: 'Jog 3 · 2 min easy', fields: ['notes'] },
          { id: 'r4', label: 'Rep 4 · 600 m @ test pace · target ~2:53 (4:49/km · 7:45/mi · 12.5 km/h · 7.7 mph)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          { id: 'j4', label: 'Jog 4 · 2 min easy', fields: ['notes'] },
          { id: 'r5', label: 'Rep 5 · 600 m @ test pace · target ~2:53 (4:49/km · 7:45/mi · 12.5 km/h · 7.7 mph)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          { id: 'j5', label: 'Jog 5 · 2 min easy', fields: ['notes'] },
          { id: 'r6', label: 'Rep 6 · 600 m @ test pace · target ~2:53 (4:49/km · 7:45/mi · 12.5 km/h · 7.7 mph)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          { id: 'j6', label: 'Jog 6 · 2 min easy', fields: ['notes'] },
          { id: 'r7', label: 'Rep 7 · 600 m @ test pace · target ~2:53 (4:49/km · 7:45/mi · 12.5 km/h · 7.7 mph)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          { id: 'j7', label: 'Jog 7 · 2 min easy', fields: ['notes'] },
          { id: 'r8', label: 'Rep 8 · 600 m @ test pace · target ~2:53 (4:49/km · 7:45/mi · 12.5 km/h · 7.7 mph)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          { id: 'j8', label: 'Jog 8 · 2 min easy', fields: ['notes'] },
          { id: 'r9', label: 'Rep 9 · 600 m @ test pace · target ~2:53 (4:49/km · 7:45/mi · 12.5 km/h · 7.7 mph)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          { id: 'j9', label: 'Jog 9 · 2 min easy', fields: ['notes'] },
          { id: 'r10', label: 'Rep 10 · 600 m @ test pace · target ~2:53 (4:49/km · 7:45/mi · 12.5 km/h · 7.7 mph)', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          { id: 'j10', label: 'Jog 10 · 2 min easy', fields: ['notes'] },
          { id: 'lb', label: 'Leaderboard · avg pace of the 10 work reps only (6,000 m)', fields: ['time', 'notes'] },
        ],
      },
      {
        id: 'cd', title: 'Cool Down', meta: '10 min easy run',
        cues: '10 min easy. Treadmill (1% incline): back to about 9–10 km/h.',
        sets: [{ id: 'cd10', label: '10 min easy', fields: ['distance', 'avgHr', 'notes'] }],
      },
    ],
    blocksRow: [
      {
        id: 'pogo_r', title: 'Warm up · Pogo Jump Series', meta: '1–2 full rounds',
        cues: 'Take yourself through 1–2 full rounds of the pogo jump series.',
        sets: [{ id: 'pogo_r1', label: 'Pogo jumps · 1–2 full rounds', fields: ['notes'] }],
      },
      {
        id: 'wu_r', title: 'B. Interval Conditioning (Row Option) · alternative', meta: '10 min Row Erg @ 18–22 s/m with 3 × 20 s at interval pace and 40 s easy',
        cues: 'Choose the run or the row, not both. 10 min Row Erg at 18–22 s/m, including 3 × 20 s at interval pace with 40 s easy after each.',
        sets: [{ id: 'rwu10', label: '10 min easy @ 18–22 s/m + 3 × 20 s interval-pace bursts', fields: ['distance', 'avgHr', 'notes'] }],
      },
      {
        id: 'rreps', title: 'Row Intervals', meta: '5 × 750 m @ 2k pace + 3–4 s/500 m · 26–30 s/m · 2:30 rest',
        cues: '5 × 750 m at 2k pace plus 3–4 s per 500 m, 26–30 s/m, with 2:30 rest after each rep.',
        sets: [
          { id: 'rr1', label: 'Rep 1 · 750 m @ 2k + 3–4 s/500 m · 26–30 s/m', fields: ['time', 'avgHr', 'notes'] },
          { id: 'rr2', label: 'Rep 2 · 750 m @ 2k + 3–4 s/500 m · 26–30 s/m', fields: ['time', 'avgHr', 'notes'] },
          { id: 'rr3', label: 'Rep 3 · 750 m @ 2k + 3–4 s/500 m · 26–30 s/m', fields: ['time', 'avgHr', 'notes'] },
          { id: 'rr4', label: 'Rep 4 · 750 m @ 2k + 3–4 s/500 m · 26–30 s/m', fields: ['time', 'avgHr', 'notes'] },
          { id: 'rr5', label: 'Rep 5 · 750 m @ 2k + 3–4 s/500 m · 26–30 s/m', fields: ['time', 'avgHr', 'notes'] },
        ],
      },
    ],
  };


  (function () {
    const s = SESSIONS.w5_thu;
    const br = id => (s.blocksRun || []).find(x => x.id === id);
    s.duration = 'Done Fri 11/13 (moved from Thu; modified: 5 of 10 reps, walk recoveries) · treadmill · 49:36 · 4.25 km Garmin (distance may be off) · HR 144/196 · LB 4:51/km · G 25071164087';
    const pogo = br('pogo');
    pogo.meta = 'Not on Garmin · 1–2 full rounds';
    pogo.cues = 'Pogo not recorded on Garmin (the watch activity starts with the treadmill run).';
    pogo.sets[0].label = 'Pogo jumps · 1–2 full rounds · not on Garmin';
    const wu = br('wu');
    wu.meta = 'Done 11/13 · 14:59 · 2.03 km Garmin · HR ~121–133 (Z2)';
    wu.cues = 'Done 11/13 (Garmin 25071164087, start 18:04 PT): auto-km laps 7:21 / 7:26 + 25 m in 0:12 = 14:59, 2.03 km, pace about 7:24/km (HR 121–133). Strides are not broken out as separate laps. Then a 1:14 near-stationary pause before rep 1.';
    wu.sets[0].label = '15 min easy · done 14:59 · 2.03 km Garmin · HR 121–133';
    wu.sets[1].label = 'Stride 1 · 20 s · not broken out on Garmin';
    wu.sets[2].label = 'Stride 2 · 20 s · not broken out on Garmin';
    wu.sets[3].label = 'Stride 3 · 20 s · not broken out on Garmin';
    const reps = br('reps');
    reps.meta = 'Done 11/13 · modified: 5 of 10 × 600 m · all set at 7.7 mph (4:51/km) · walk recoveries · LB 4:51/km';
    reps.cues = 'Done Fri 11/13 on a treadmill (Week 5 Thursday interval moved to Friday). Terry: 5 × 600 m (not 10), all at 7.7 mph (12.4 km/h, 4:51/km, 7:48/mi, about 2:54 per rep); recoveries were walks, not jogs (2:30 after rep 1, then 3 min); stopped at 5 on purpose. Garmin laps 5/7/9/11/13 are the work reps, alternating with near-zero-distance walks; watch distances are short (0.41–0.48 km vs 600 m), so Garmin lap paces are not the running pace. Terry: rep 4 finished at the same time as the others; he pressed the lap button late, so the watch lap ran long (3:01) and is corrected to 2:54. Leaderboard uses corrected work-rep times 2:54 / 2:54 / 2:55 / 2:54 / 2:55 over 5 × 600 m belt: 4:51/km (7:48/mi). Per-rep (time · belt pace · HR avg/max): R1 2:54 · 4:49/km (7:46/mi) · 161/177; R2 2:54 · 4:50/km (7:47/mi) · 166/186; R3 2:55 · 4:52/km (7:51/mi) · 172/190; R4 2:54 · 4:50/km (7:47/mi) · 177/195 (watch lap 3:01, late button); R5 2:55 · 4:52/km (7:49/mi) · 177/196. Garmin recoveries: 2:13 / 2:35 / 3:13 / 3:36 (Terry: 2:30, then 3 min). Coach: the 10-min test pace (4:49/km) was too aggressive for 10 × 600 m today — even 5 reps with walk recoveries reached Z4/Z5 (max 196, near HRmax 200). Re-evaluate rep pace, or keep 4:51/km with jog recoveries as the build target. Session totals: 49:36, 4.25 km / 2.64 mi Garmin (distance may be off vs the belt), HR 144 avg / 196 max (chest strap), 619 kcal. Zones (Garmin-set, from samples): below 100 0:26 · Z1 2:57 · Z2 25:54 · Z3 4:44 · Z4 7:06 · Z5 8:26.';
    const work = {
      r1: 'Rep 1 · done 2:54 · 4:49/km (7:46/mi) · HR 161/177 · set 7.7 mph',
      j1: 'Recovery 1 · walk 2:13 Garmin (Terry: 2:30)',
      r2: 'Rep 2 · done 2:54 · 4:50/km (7:47/mi) · HR 166/186 · set 7.7 mph',
      j2: 'Recovery 2 · walk 2:35 Garmin (Terry: 3 min)',
      r3: 'Rep 3 · done 2:55 · 4:52/km (7:51/mi) · HR 172/190 · set 7.7 mph',
      j3: 'Recovery 3 · walk 3:13 Garmin (Terry: 3 min)',
      r4: 'Rep 4 · done 2:54 · 4:50/km (7:47/mi) · HR 177/195 · set 7.7 mph (watch lap 3:01, late button)',
      j4: 'Recovery 4 · walk 3:36 Garmin (Terry: 3 min)',
      r5: 'Rep 5 · done 2:55 · 4:52/km (7:49/mi) · HR 177/196 · set 7.7 mph',
      j5: 'Recovery 5 · no separate jog · went to cool-down walk',
      lb: 'Leaderboard · 4:51/km (7:48/mi) · avg of 5 work reps (2:54 / 2:54 / 2:55 / 2:54 / 2:55 over 5 × 600 m)',
    };
    reps.sets.forEach(set => {
      if (work[set.id]) set.label = work[set.id];
      else if (/^r(6|7|8|9|10)$/.test(set.id) || /^j(6|7|8|9|10)$/.test(set.id)) {
        set.label = set.id.startsWith('r') ? (set.id.replace('r', 'Rep ') + ' · not done (stopped at 5 on purpose)') : (set.id.replace('j', 'Jog ') + ' · not done (stopped at 5)');
      }
    });
    const cd = br('cd');
    cd.meta = 'Done 11/13 · walk 7:07 (not a 10 min easy run)';
    cd.cues = 'Cool-down was a walk (Terry), 7:07 Garmin, 3 m, HR 138 avg / 193 max (193 is residual from the end of rep 5). Not the planned 10 min easy run.';
    cd.sets[0].label = 'Cool-down · walk 7:07 · not a 10 min easy run';
    const row = (s.blocksRow || []).find(x => x.id === 'wu_r');
    if (row) {
      row.meta = 'Not used · he ran';
      row.cues = 'Row option not used. Thursday interval was moved to Friday and completed as a treadmill run.';
    }
    const rreps = (s.blocksRow || []).find(x => x.id === 'rreps');
    if (rreps) {
      rreps.meta = 'Not used · he ran';
      rreps.cues = 'Row option not used.';
    }
  })();

  // Fri 11/13 · typical rest day. The Thursday interval session was moved and done today (logged on w5_thu).
  SESSIONS.w5_fri = {
    name: 'Rest',
    duration: 'Typical rest day · Thursday Interval Conditioning was moved and done today (see Thu 11/12 / w5_thu)',
    blocks: [{
      id: 'rest', title: 'Rest', meta: 'Thursday interval moved to Friday and completed (modified) — the log is on w5_thu',
      cues: 'No separate Friday session. The Week 5 Thursday Interval Conditioning workout was moved to Friday 11/13 and logged on the Thursday card (5 of 10 × 600 m, walk recoveries, treadmill). Day burn 11/13: Garmin 3,686 kcal (BMR 2,544 + active 1,142, 12,839 steps); Oura 3,354 (active 629, 8,091 steps); best estimate ~3,400 kcal.',
      sets: [{ id: 'rest1', label: 'No separate Friday session · interval logged on Thu (w5_thu)', fields: ['notes'] }],
    }],
  };

  // Sat 11/14 · Week 5 Tempo Conditioning Day (Marchon app). DONE Sun 11/15, moved; outdoor run, San Francisco.
  SESSIONS.w5_sat = {
    name: 'Tempo Conditioning Day',
    modality: true,
    hrCard: 'tempo3',
    tempoTimer: { work: 10, rest: 2, sets: 3 },
    duration: 'Done Sun 11/15 (moved from Sat) · outdoor · San Francisco · 7.20 km / 4.47 mi · 52:39 · HR 148/167 · LB 6:53/km · G 25092449899',
    blocksRun: [
      {
        id: 'pogo', title: 'Warm up · Pogo Jump Series', meta: 'Not on Garmin · 1–2 rounds planned',
        cues: 'Pogo jump series was prescribed (1–2 full rounds) but is not on the Garmin activity.',
        sets: [{ id: 'pogo1', label: 'Pogo jumps · not on Garmin', fields: ['notes'] }],
      },
      {
        id: 'wu', title: 'A. Tempo Conditioning (Run Option) · Easy Run', meta: '✓ Done 11/15 · 10:00 · 1.38 km · 7:16/km (11:41/mi) · HR 136/146',
        cues: 'Done Sun 11/15 outdoor (San Francisco, start 15:16 PT). Garmin laps 1–2 are the 10 min easy: 1.38 km · 7:16/km (11:41/mi) · HR 136 avg / 146 max (Z2, with some Z3 toward the end).',
        sets: [{ id: 'wu10', label: '10 min easy · done 10:00 · 1.38 km · 7:16/km · HR 136/146', fields: ['distance', 'avgHr', 'notes'] }],
      },
      {
        id: 'tempo', title: 'Tempo Run', meta: '✓ Done 11/15 · 3 × 10 min · LB 6:53/km (11:05/mi) · work HR 153/152/154 (Z3, target 140–155)',
        cues: 'Done Sun 11/15 outdoor (San Francisco). Garmin work reps are laps 3–4 / 6–7 / 9–10 (each exactly 10:00; auto-km splits inside the step). Per-rep (time · dist · pace · HR avg/max): T1 10:00 · 1.486 km · 6:44/km (10:50/mi) · 153/167; T2 10:00 · 1.469 km · 6:48/km (10:57/mi) · 152/160; T3 10:00 · 1.399 km · 7:09/km (11:30/mi) · 154/161. Leaderboard is average pace over the 30 min of work only: 4.35 km in 30:00 = 6:53/km (11:05/mi). Recoveries (laps 5 and 8): 2:06 · 0.21 km · 10:13/km · HR 138/157, then 2:01 · 0.23 km · 8:37/km · HR 141/151. Judge by HR Z3 139–158 (target 140–155): all three rep averages were in the 140–155 band and in Z3; maxes 167 / 160 / 161 briefly entered Z4 (mostly rep 1). Pace was slower than the 5:40–6:00/km outdoor expectation, and rep 3 faded to 7:09/km, but effort stayed consistent and moderate. Coach card still holds: aerobic and controlled, not a test. Avoid comparing this pace to Thursday\'s test-pace intervals.',
        sets: [
          { id: 't1', label: 'Tempo 1 · done 10:00 · 1.486 km · 6:44/km (10:50/mi) · HR 153/167', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          { id: 'tr1', label: 'Easy jog 2 min · done 2:06 · 0.21 km · 10:13/km · HR 138/157', fields: ['notes'] },
          { id: 't2', label: 'Tempo 2 · done 10:00 · 1.469 km · 6:48/km (10:57/mi) · HR 152/160', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
          { id: 'tr2', label: 'Easy jog 2 min · done 2:01 · 0.23 km · 8:37/km · HR 141/151', fields: ['notes'] },
          { id: 't3', label: 'Tempo 3 · done 10:00 · 1.399 km · 7:09/km (11:30/mi) · HR 154/161', fields: ['distance', 'time', 'avgHr', 'rpe', 'notes'] },
        ],
      },
      {
        id: 'cd', title: 'Cool Down', meta: '✓ Done 11/15 · 8:33 (short of 10 min planned) · 1.03 km · 8:18/km (13:22/mi) · HR 146/155',
        cues: 'Garmin laps 11–12: 8:33 (planned 10 min), 1.03 km · 8:18/km (13:22/mi) · HR 146 avg / 155 max (still Z3, not fully easy Z2). Session total 52:39 vs 54 min planned.',
        sets: [{ id: 'cd10', label: 'Cool-down · done 8:33 · 1.03 km · 8:18/km · HR 146/155', fields: ['distance', 'avgHr', 'notes'] }],
      },
    ],
    blocksRow: [
      {
        id: 'alt_row', title: 'B. Tempo Conditioning (Row Option) · alternative', meta: 'Not used · he ran',
        cues: 'Choose run or row, not both. The row option was not used; this was completed as an outdoor run in San Francisco.',
        sets: [{ id: 'altr1', label: 'Notes', fields: ['notes'] }],
      },
    ],
  };

  ['w5_sun'].forEach(id => {
    SESSIONS[id] = {
      name: 'Awaiting screenshots',
      blocks: [{
        id: 'tbd', title: 'Session not added yet', meta: 'Added once the coach app screenshot comes in · notes only for now',
        sets: [{ id: 'tbd1', label: 'Notes', fields: ['notes'] }],
      }],
    };
  });

  // —— Week 6 sessions ——
  // Mon 11/16 · Week 6 Full Body 1 (Squat Focused), from Terry's Marchon app screenshot 11/16. Planned.
  SESSIONS.w6_mon = cloneSession('w2_mon');
  (function () {
    const s = SESSIONS.w6_mon;
    const b = id => s.blocks.find(x => x.id === id);
    s.duration = 'Done 11/16 evening ~7 PM PT · regular gym (45 lb bar assumed, not the apartment Freedom Rack) · squat 129.3 / 133.8 / 138.3 kg (305 lb × 3 confirmed by Marchon history 11/23) · B done (row swapped) · C/D skipped · Garmin strength 53:25 (moving 15:26) · HR 101/149 · Z1 19:51 · Z2 8:02 · Z3 1:41 · 357 kcal · G 25104157546';
    const wu = b('wu');
    wu.meta = 'Circuit · repeat 2x · not separately reported';
    wu.cues = 'Warm-up (1 min Bike Erg · 10/10 Split Stance Leaps · 6 reps 90/90 Hip Rotations, repeat 2x) was not separately reported. Session was at the regular gym, evening ~7 PM PT.';
    wu.sets.forEach((x, i) => { x.label = 'Round ' + (i + 1) + ' · Bike Erg 1 min · Leaps 10/10 · 90/90 x6 · not separately reported'; });
    const bs = b('bs');
    bs.sets = bs.sets.slice(0, 3);
    bs.meta = 'Done 11/16 · 3 × 3 · regular gym (45 lb bar assumed) · 129.3 / 133.8 / 138.3 kg (285 / 295 / 305 lb) · set 3 confirmed 138.3 kg (305 lb) × 3 · LB 138.3 kg (305 lb) × 3';
    bs.cues = 'Done 11/16 evening at the regular gym (not the apartment Nautilus Freedom Rack). Bar weight assumed to be a standard 45 lb / 20.4 kg bar unless told otherwise — not comparable to last week\'s Freedom Rack numbers (44 lb / 20 kg built-in bar counted). Set 1: 129.3 kg (285 lb) × 3, solid. Set 2: 133.8 kg (295 lb) × 3, good. Set 3: 138.3 kg (305 lb) × 3, confirmed by Marchon history 11/23 (all 3 reps). Leaderboard: 138.3 kg (305 lb) × 3. Last free-bar squat (Mon 11/2, Irving, barefoot): 102.1 / 111.1 / 120.2 / 120.2 kg (225 / 245 / 265 / 265 lb) × 5. Last Freedom Rack squat (Mon 11/9): 4 × 4 @ 124.7 kg (275 lb) @ RPE 8 — not directly comparable.';
    bs.sets[0].label = 'Set 1 · done 3 @ 129.3 kg (285 lb) · solid · regular gym (45 lb bar assumed)';
    bs.sets[1].label = 'Set 2 · done 3 @ 133.8 kg (295 lb) · good · regular gym (45 lb bar assumed)';
    bs.sets[2].label = 'Set 3 · done 3 @ 138.3 kg (305 lb) · confirmed (Marchon history 11/23) · leaderboard';
    const pp = b('pp');
    pp.meta = 'Done 11/16 · 3 supersets · Weighted Push Up 15 / 15 / 12 @ +20 kg (44 lb) · row swapped to DB single-arm row 3 × 8 @ 27 kg (60 lb)';
    pp.cues = 'Done 11/16 (app screenshot, 7:26 PM PT). Weighted push-up 15, 15, 12 @ +20 kg (44 lb) — no heavier plate available (suggested was +25 kg / 55 lb). Cable seated row was swapped (cables unavailable) to DB single-arm row 8, 8, 8 @ 27 kg (60 lb).';
    pp.sets.forEach((x) => {
      if (x.id === 'pu1') x.label = 'Weighted Push Up 1 · done 15 @ +20 kg (44 lb) · no heavier plate available';
      if (x.id === 'pu2') x.label = 'Weighted Push Up 2 · done 15 @ +20 kg (44 lb)';
      if (x.id === 'pu3') x.label = 'Weighted Push Up 3 · done 12 @ +20 kg (44 lb)';
      if (x.id === 'csr1') x.label = 'DB single-arm row 1 · swap (cables unavailable) · done 8 @ 27 kg (60 lb)';
      if (x.id === 'csr2') x.label = 'DB single-arm row 2 · swap · done 8 @ 27 kg (60 lb)';
      if (x.id === 'csr3') x.label = 'DB single-arm row 3 · swap · done 8 @ 27 kg (60 lb)';
    });
    const gl = b('gl');
    gl.meta = 'Skipped 11/16 · Barbell Hip Thrust · 3 × 5–8';
    gl.cues = 'Skipped 11/16: Terry called the session after block B. Last logged hip thrust was Mon 11/2: 3 × 12 @ 40.8 kg (90 lb).';
    gl.sets.forEach((x, i) => { x.label = 'Hip Thrust ' + (i + 1) + ' · skipped (called it after B)'; });
    const fin = b('fin');
    fin.meta = 'Skipped 11/16 · Arms + Abs · repeat 3x';
    fin.cues = 'Skipped 11/16: EZ bar preacher curl, cable rope pushdown and rope cable crunch not done — Terry called the session after block B.';
    fin.sets.forEach(x => { x.label = x.label.replace(' · 10–15', ' · skipped (called it after B)'); });
  })();


  SESSIONS.w6_tue = {
    name: 'Easy Conditioning',
    modality: true,
    hrCard: 'easy3',
    duration: 'Done 11/17 · 50:07 of the 60 min plan · 6.09 km / 3.79 mi · 8:13/km · HR 128/148 · Z1 9:26 · Z2 31:49 · Z3 8:27 · 547 kcal · G 25115527210',
    blocksRun: [
      {
        id: 'pogo', title: 'Warm up · Pogo Jump Series', meta: 'Not on Garmin',
        cues: 'Pogo not recorded on Garmin (common — the watch activity starts with the run). Planned: Pogo Jump Series.',
        sets: [{ id: 'pogo1', label: 'Pogo Jump Series · not on Garmin', fields: ['notes'] }],
      },
      {
        id: 'easy', title: 'A. Easy Conditioning (Run Option)', meta: '✓ Done 11/17 · for time · 50:07 of the 60 min progressive run · 6.09 km / 3.79 mi · HR 128/148',
        cues: 'Done 11/17, start 6:56 PM PT. Garmin 25115527210 (nightly pull 9:35 PM PT): 6.09 km / 3.79 mi in 50:07 of the 60 min prescribed (8:13/km, 13:14/mi, 4.54 mph), HR 128 avg / 148 max, Z1 9:26 · Z2 31:49 · Z3 8:27, km splits 8:22, 8:29, 8:13, 8:11, 8:15, 7:52, 547 kcal. HR progressed 114 to 142–147, which fits the gears (Easy low Z2 through Aerobic low Z3). Coach (Marchon card, Terry 11/17): choose the run OR row option, not both. Execution: 60 min progressive run; no rest from Easy to Base etc.; go through the gears here but keep it still conversational. Effort: Easy Run (low Z2), Base Run (High Z2), Aerobic Run (Low Z3); remainder of the Effort line was cut off in the screenshot. Individual gear splits were not marked on Garmin, so the shortfall versus 60 min is not assigned to a specific block.',
        sets: [
          { id: 'easy20', label: '20 min Easy Run (low Z2) · prescribed · no rest into Base', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          { id: 'base20', label: '20 min Base Run (high Z2) · prescribed · no rest into Aerobic', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          { id: 'aero15', label: '15 min Aerobic Run (low Z3) · prescribed · no rest into Easy', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          { id: 'easy5', label: '5 min Easy Run · prescribed', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          { id: 'total', label: 'Total · done 50:07 of 60 · 6.09 km / 3.79 mi · 8:13/km (13:14/mi, 4.54 mph) · HR 128/148 · G 25115527210', fields: ['distance', 'avgHr', 'notes'] },
        ],
      },
    ],
    blocksRow: [
      {
        id: 'pogo_r', title: 'Warm up · Pogo Jump Series', meta: 'Not used · he ran',
        cues: 'Pogo Jump Series. Row option was not used.',
        sets: [{ id: 'pogo_r1', label: 'Pogo jumps · not used (he ran)', fields: ['notes'] }],
      },
      {
        id: 'alt_row', title: 'B. Easy Conditioning (Row Option) · alternative', meta: 'Not used · he ran · row structure not visible in the screenshot',
        cues: 'Coach (Marchon card): choose the run OR row option, not both. The row option exists, but its structure was not visible in the screenshot (the card was scrolled on the Run option).',
        sets: [{ id: 'altr1', label: 'Row option · not used (he ran) · structure not visible', fields: ['notes'] }],
      },
    ],
  };

  ['w6_wed', 'w6_thu', 'w6_sat', 'w6_sun'].forEach(id => {
    SESSIONS[id] = {
      name: 'Awaiting screenshots',
      blocks: [{
        id: 'tbd', title: 'Session not added yet', meta: 'Added once the coach app screenshot comes in · notes only for now',
        sets: [{ id: 'tbd1', label: 'Notes', fields: ['notes'] }],
      }],
    };
  });

  SESSIONS.w6_fri = {
    name: 'Rest',
    duration: 'Typical rest day',
    blocks: [{
      id: 'rest', title: 'Rest', meta: 'Typical rest day · no session prescribed',
      cues: 'Friday is the typical rest day in this Hybrid week. Thursday interval and weekend tempo cards will be added once their screenshots come in.',
      sets: [{ id: 'rest1', label: 'Rest', fields: ['notes'] }],
    }],
  };



  // —— Week 7 sessions ——
  // Mon 11/23 · Week 7 Full Body 1 (Squat Focused). Partial actuals: top set and back-off 1 in; back-off 2 and accessories pending.
  SESSIONS.w7_mon = cloneSession('w2_mon');
  (function () {
    const s = SESSIONS.w7_mon;
    const b = id => s.blocks.find(x => x.id === id);
    s.duration = 'Partial · squat top 152 kg (335 lb), presumably 3 reps (unconfirmed) · back-off 1 124.7 kg (275 lb) · back-off 2 and accessories pending · Garmin strength 36:41 · HR 92/130 · 219 kcal · Z1 13:24, Z2 2:52 · G 25179727838';
    const wu = b('wu');
    wu.meta = 'Circuit · repeat 2x · 1 min Bike Erg · 10/10 Split Stance Leaps · 6/6 90/90 Hip Rotations';
    wu.cues = 'From the Marchon app screenshot (Terry 11/23): 1 min Bike Erg, 10/10 Split Stance Leaps, 6/6 90/90 Hip Rotations, repeat 2x.';
    wu.sets.forEach((x, i) => { x.label = 'Round ' + (i + 1) + ' · Bike Erg 1 min · Leaps 10/10 · 90/90 6/6'; });
    const bs = b('bs');
    bs.sets = bs.sets.slice(0, 3);
    bs.meta = 'Partial · top 152 kg (335 lb), presumably 3 reps (unconfirmed) · back-off 1 124.7 kg (275 lb) · back-off 2 pending · 2 min rest';
    bs.cues = 'Partial actuals (Terry 11/24): top set 152 kg (335 lb), presumably 3 reps — reps unconfirmed, so this is not logged as a confirmed 3RM. Back-off 1: 124.7 kg (275 lb), about 82% of the 335 lb top set (in the prescribed 80–90% band); reps not separately confirmed (plan was 3). Back-off 2 pending. This top set is above the planned 138–143 kg (304–315 lb) window and above last Monday\'s confirmed 138.3 kg (305 lb) × 3 and the 10/12 Phase 6 KPI of 142.88 kg (315 lb) × 3; it is still below the all-time 3RM of 163.3 kg (360 lb). Accessories (B–D) still pending. Garmin 25179727838: strength 36:41, HR 92/130, 219 kcal, Z1 13:24 · Z2 2:52 (19:21 PT).';
    bs.sets[0].label = 'Set 1 · top 152 kg (335 lb) · presumably 3 reps (unconfirmed)';
    bs.sets[1].label = 'Set 2 · back-off 1 · 124.7 kg (275 lb) · reps not confirmed (plan was 3)';
    bs.sets[2].label = 'Set 3 · back-off 2 · pending';
    const pp = b('pp');
    pp.meta = 'Superset · 3 sets · Weighted Push Up 5–10 · Cable Seated Row 5–10 · 2 min rest between supersets';
    pp.cues = 'From the Marchon app screenshot (Terry 11/23): 3 supersets of Weighted Push Up 5–10 and Cable Seated Row 5–10, 2 min rest between supersets. Last Monday (11/16): push-up 15 / 15 / 12 @ +20 kg (44 lb) (no heavier plate available); cable row swapped to DB single-arm row 3 × 8 @ 27 kg (60 lb) because cables were unavailable. Last cable seated row (Mon 11/9): 3 × 10 @ 38.6 kg (85 lb).';
    pp.sets.forEach((x) => {
      if (x.id.startsWith('pu')) x.label = x.id.replace('pu', 'Weighted Push Up ') + ' · 5–10';
      if (x.id.startsWith('csr')) x.label = x.id.replace('csr', 'Cable Seated Row ') + ' · 5–10';
    });
    const gl = b('gl');
    gl.meta = 'Straight set · 3 × 5–8 Barbell Hip Thrust · 2 min rest';
    gl.cues = 'From the Marchon app screenshot (Terry 11/23): Barbell Hip Thrust, 3 sets of 5–8, 2 min rest. Skipped last Monday (11/16). Last logged hip thrust was Mon 11/2: 3 × 12 @ 40.8 kg (90 lb).';
    gl.sets.forEach((x, i) => { x.label = 'Hip Thrust ' + (i + 1) + ' · 5–8'; });
    const fin = b('fin');
    fin.meta = 'Circuit · repeat 3x · EZ Bar Preacher Curl 5–10 · Cable Rope Push Down 5–10 · Rope Cable Crunch 5–10 · 2 min rest between tri-sets';
    fin.cues = 'From the Marchon app screenshot (Terry 11/23): 3 rounds of EZ Bar Preacher Curl 5–10, Cable Rope Push Down 5–10, and Rope Cable Crunch 5–10, 2 min rest between rounds. Arms + abs were skipped last Monday (11/16) and the week before (11/9).';
    fin.sets.forEach(x => {
      x.label = x.label
        .replace('Ez Bar Preacher Curl · 10–15', 'EZ Bar Preacher Curl · 5–10')
        .replace('Cable Rope Push Down · 10–15', 'Cable Rope Push Down · 5–10')
        .replace('Rope Cable Crunch · 10–15', 'Rope Cable Crunch · 5–10');
    });
  })();

  SESSIONS.w7_tue = {
    name: 'Easy Conditioning',
    modality: true,
    hrCard: 'easy3',
    duration: 'Done 11/24 · treadmill 0% · start 6:58 PM PT · 50:07 · LB 3.21 mi / 5.17 km (15:37/mi, 9:42/km) · Garmin 5.29 km / 3.29 mi · HR 127/142 · Z1 7:32 · Z2 40:48 · Z3 1:30 · 523 kcal · moving 44:52 · G 25190971876',
    blocksRun: [
      {
        id: 'easy', title: 'A. Easy Conditioning (Run Option)', meta: '✓ Done 11/24 · for time · 50:07 · treadmill 0% · LB 3.21 mi / 5.17 km · HR 127/142',
        cues: 'Done 11/24, start 6:58 PM PT, indoor treadmill at 0% incline. Terry leaderboard (total distance over the 50 min): 3.21 mi / 5.17 km (15:37/mi, 9:42/km, 3.84 mph). Garmin 25190971876 (activity name Hybrid: Easy Conditioning Day - , type running): 5.29 km / 3.29 mi in 50:07 (moving 44:52), HR 127 avg / 142 max, 523 kcal. Coach zones from samples (Z1 100–118, Z2 119–138, Z3 139–158, Z4 159–178, Z5 179+): Z1 7:32 · Z2 40:48 · Z3 1:30 · Z4/Z5 0 · plus 0:18 below 100. Garmin marked 12 laps matching the plan (10 min easy split as 8:37 + 1:23; then 6:00/2:00 × 4; 8:00 easy + 0:07). Base avgs all in 130–138: 130 / 131 / 131 / 134 (maxes 136 / 139 / 140 / 142; bases 2–4 briefly over 138). Recoveries were walks (Garmin 0.13 / 0.08 / 0.03 / 0.06 km in 2:00; avg HR 114 / 112 / 117 / 115, in Z1). He had said beforehand the very easy jog blocks might be walks.',
        sets: [
          { id: 'easy10', label: '10 min easy · done 10:00 · Garmin laps 1–2 1.16 km · HR 123/133 then 126/130', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          { id: 'base1', label: 'Base 1 · done 6:00 · 0.73 km · 8:14/km · HR 130/136 · avg in 130–138, max in band', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          { id: 'jog1', label: 'Recovery 1 · walk 2:00 · 0.13 km · HR 114/132', fields: ['distance', 'avgHr', 'notes'] },
          { id: 'base2', label: 'Base 2 · done 6:00 · 0.72 km · 8:23/km · HR 131/139 · avg in 130–138, max 1 over', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          { id: 'jog2', label: 'Recovery 2 · walk 2:00 · 0.08 km · HR 112/132', fields: ['distance', 'avgHr', 'notes'] },
          { id: 'base3', label: 'Base 3 · done 6:00 · 0.72 km · 8:18/km · HR 131/140 · avg in 130–138, max 2 over', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          { id: 'jog3', label: 'Recovery 3 · walk 2:00 · 0.03 km · HR 117/139', fields: ['distance', 'avgHr', 'notes'] },
          { id: 'base4', label: 'Base 4 · done 6:00 · 0.73 km · 8:15/km · HR 134/142 · avg in 130–138, max 4 over', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          { id: 'jog4', label: 'Recovery 4 · walk 2:00 · 0.06 km · HR 115/135', fields: ['distance', 'avgHr', 'notes'] },
          { id: 'easy8', label: '8 min easy · done 8:00 · 0.92 km · 8:42/km · HR 131/138 · plus 0:07 leftover', fields: ['distance', 'avgHr', 'rpe', 'notes'] },
          { id: 'total', label: 'Total · done 50:07 · LB 3.21 mi / 5.17 km (15:37/mi, 9:42/km) · Garmin 5.29 km / 3.29 mi · HR 127/142 · G 25190971876', fields: ['distance', 'avgHr', 'notes'] },
        ],
      },
    ],
    blocksRow: [
      {
        id: 'alt_row', title: 'B. Easy Conditioning (Row Option) · alternative', meta: 'Not used · he ran',
        cues: 'Coach (Marchon card): choose the run OR the row option, not both. The row option was not used; he ran on the treadmill at 0% incline. Row structure was not captured in the earlier card update.',
        sets: [{ id: 'altr1', label: 'Row option · not used (he ran)', fields: ['notes'] }],
      },
    ],
  };

  // Wed 11/25 · Week 7 Full Body 2 (Press Focused). Done (D skipped). Garmin 25201166918 synced.
  SESSIONS.w7_wed = cloneSession('w2_wed');
  (function () {
    const s = SESSIONS.w7_wed;
    const b = id => s.blocks.find(x => x.id === id);
    s.duration = 'Done 11/25 (D skipped) · start ~3:50–4:00 PM PT · press 3RM 83.9 kg (185 lb) × 3 (hard, ties 10/14 KPI) · back-offs 70.3 kg (155 lb) × 3, twice (set 2 assumed) · AM weigh-in 241.2 lb · Garmin strength 91:43 · moving 33:35 · HR 103/167 · Z1 26:13 · Z2 14:50 · Z3 5:15 · Z4 1:45 · Z5 0 · 595 kcal · G 25201166918';
    const sm = b('sm');
    sm.meta = 'Done · circuit · repeat 2x · 1 min Ski Erg · 5/5 KB Arm Bar · 10–15 Cable Face Pull';
    sm.cues = 'Done 11/25 (Terry). From the Marchon card: 1 min Ski Erg, 5/5 KB Arm Bar, 10–15 Cable Face Pull, repeat 2x.';
    sm.sets.forEach((x, i) => { x.label = 'Round ' + (i + 1) + ' · done · Ski Erg 1 min · KB Arm Bar 5/5 · Face Pull 10–15'; });
    const sp = b('sp');
    sp.sets = sp.sets.slice(0, 3);
    sp.meta = 'Done 11/25 · 3RM 83.9 kg (185 lb) × 3 (hard, ties 10/14 KPI) · back-offs 70.3 kg (155 lb) × 3, twice (set 2 assumed)';
    sp.cues = 'Done 11/25. Card: build to a 3RM, then 2 sets of 3 at 80–90% of today\'s 3RM. Top set 83.9 kg (185 lb) × 3, hard — ties the Phase 6 KPI 3RM from Wed 10/14 (83.9 kg / 185 lb × 3). Back-off 1: 70.3 kg (155 lb) × 3, about 84% of 185 (in the 80–90% band). Back-off 2 was not reported separately; logged as 70.3 kg (155 lb) × 3, assumed. Garmin 25201166918 "Strength" (strength_training), start 4:04 PM PT (00:04 UTC 11/26): total 91:43, moving 33:35, HR avg 103 / max 167 (chest strap; max consistent with the hard 3RM press set), 595 kcal. Garmin own HR zones (boundaries 97/116/136/155/175, not coach zones): Z1 26:13 · Z2 14:50 · Z3 5:15 · Z4 1:45 · Z5 0. No distance or laps.';
    sp.sets[0].label = 'Set 1 · 3RM · done 83.9 kg (185 lb) × 3 · hard · ties 10/14 KPI';
    sp.sets[1].label = 'Set 2 · back-off 1 · done 70.3 kg (155 lb) × 3';
    sp.sets[2].label = 'Set 3 · back-off 2 · 70.3 kg (155 lb) × 3 · assumed (not reported separately)';
    const qg = b('qg');
    qg.meta = 'Done 11/25 · 3 sets @ 18.1 kg (40 lb) DBs · reps not reported (card 5–8/leg)';
    qg.cues = 'Done 11/25: 3 sets of deficit DB reverse lunge with 18.1 kg (40 lb) DBs. Reps were not reported; the card says 5–8/leg.';
    qg.sets.forEach((x, i) => { x.label = 'Set ' + (i + 1) + ' · done 18.1 kg (40 lb) DBs · reps not reported (card 5–8/leg)'; });
    const pu = b('pu');
    pu.meta = 'Done 11/25 · chin-up 3 × 8 BW + strict dip 3 × 8 BW';
    pu.cues = 'Done 11/25: chin-up 3 × 8 bodyweight and strict dip 3 × 8 bodyweight (Terry: 8 and 8 on all chin and dip sets). Last logged (10/28): chin-up 3 × 6 BW, dip 3 × 10 BW. Week 5 (11/11) loads were not reported.';
    pu.sets.forEach(x => {
      if (x.id.startsWith('chin')) x.label = x.id.replace('chin', 'R') + ' · Chin Up · done 8 · bodyweight';
      if (x.id.startsWith('dip')) x.label = x.id.replace('dip', 'R') + ' · Strict Dip · done 8 · bodyweight';
    });
    const dc = b('dc');
    dc.meta = 'Skipped';
    dc.cues = 'Skipped 11/25. Terry said this was the complete workout: warm-up, press, lunges, chin-ups and dips, and arms (E). D (rear delt fly + seated calf raise) was not done.';
    dc.sets.forEach(x => { x.label = x.label.replace(' · 10–15', ' · skipped'); });
    const arms = b('arms');
    arms.meta = 'Done 11/25 · curl 27.2 kg (60 lb) × 5, 7, 7 · pushdown 22.7 kg (50 lb) × 10, then 25 kg (55 lb) × 10, × 10';
    arms.cues = 'Done 11/25. Cable standing curl: 27.2 kg (60 lb) × 5, 7, 7. Cable tricep pushdown: 22.7 kg (50 lb) × 10, then 25 kg (55 lb) × 10, × 10.';
    const armLabels = {
      bi1: 'R1 · Cable Standing Curl · done 27.2 kg (60 lb) × 5',
      tr1: 'R1 · Cable Tricep Pushdown · done 22.7 kg (50 lb) × 10',
      bi2: 'R2 · Cable Standing Curl · done 27.2 kg (60 lb) × 7',
      tr2: 'R2 · Cable Tricep Pushdown · done 25 kg (55 lb) × 10',
      bi3: 'R3 · Cable Standing Curl · done 27.2 kg (60 lb) × 7',
      tr3: 'R3 · Cable Tricep Pushdown · done 25 kg (55 lb) × 10',
    };
    arms.sets.forEach(x => { if (armLabels[x.id]) x.label = armLabels[x.id]; });
  })();

  // Thu 11/26 · Week 7 Interval Conditioning. Corrected 11/26 evening: Garmin work laps included pre-rep rest; treadmill 0% speeds are the true run paces. Marchon screenshot still not received.
  SESSIONS.w7_thu = {
    name: 'Interval Conditioning',
    duration: 'Done 11/26 · treadmill 0% · start 10:03 AM PT · 7 of 8 × 400 m · LB 7.86 mph (4:45/km, 7:38/mi) in 13:17 · Garmin 5.35 km / 3.32 mi · 52:56 · moving 38:12 · HR 145/189 · 681 kcal · G 25209122991',
    blocks: [
      {
        id: 'wu', title: 'Warm-up (Garmin)', meta: 'Done · 1.00 km 8:44/km (HR 120/128) + 0.63 km 9:56/km (HR 124/130)',
        cues: 'Garmin laps 1–2, unchanged. Marchon prescription not received (not invented).',
        sets: [
          { id: 'wu1', label: 'Lap 1 · 1.00 km · 8:44/km (14:03/mi, 4.27 mph) · HR 120/128', fields: ['distance', 'time', 'avgHr', 'notes'] },
          { id: 'wu2', label: 'Lap 2 · 0.63 km · 9:56/km · HR 124/130', fields: ['distance', 'time', 'avgHr', 'notes'] },
        ],
      },
      {
        id: 'reps', title: 'Work reps · 7 of 8 × 400 m', meta: '✓ Done 11/26 · treadmill 0% · stopped at 7 · LB 7.86 mph (4:45/km, 7:38/mi)',
        cues: 'Terry: plan was 8 × 400 m at 7.9 mph on a flat treadmill (0%); he did 7 and stopped at 7. Reps 1–5 at 7.9 mph (12.7 km/h, ~4:43/km, ~7:36/mi), 400 m ≈ 1:53 (113 s). Reps 6–7 at 7.7 mph (12.4 km/h, ~4:51/km, ~7:48/mi), 400 m ≈ 1:56 (116 s). Those 1:53/1:56 times are computed from the treadmill speed; each Garmin work lap ended exactly when he stopped running. The Garmin work laps (123, 133, 136, 139, 177, 187, 257 s) include extra rest he took before starting each rep, and each is followed by a 60 s rest lap. For each rep, rest = 60 s plus (lap time − run time). Total rest: 1:10, 1:20, 1:23, 1:26, 2:04, 2:11, 3:21. He recalled about 15 s of extra rest on reps 1–3, about an extra minute on reps 4–5, and more (2–3 min) on reps 6–7; the logged splits use the formula, not those estimates. Garmin lap distances (331–390 m) are watch estimates; the treadmill 400 m is the true distance. Leaderboard is average work pace over 7 × 400 m in 13:17 (797 s): 7.86 mph (exactly 7.859 mph; 12.65 km/h; 4:45/km; 7:38/mi). Marchon screenshot not received; no card details invented.',
        sets: [
          { id: 'r1', label: 'Rep 1 · 400 m · 1:53 @ 7.9 mph (12.7 km/h, ~4:43/km, ~7:36/mi) · computed · HR 151/172', fields: ['distance', 'time', 'avgHr', 'notes'] },
          { id: 'j1', label: 'Rest 1 · total 1:10 (60 s lap + 0:10 pre-rep from 123 s work lap)', fields: ['time', 'notes'] },
          { id: 'r2', label: 'Rep 2 · 400 m · 1:53 @ 7.9 mph · computed · HR 154/180', fields: ['distance', 'time', 'avgHr', 'notes'] },
          { id: 'j2', label: 'Rest 2 · total 1:20 (60 s + 0:20 from 133 s lap)', fields: ['time', 'notes'] },
          { id: 'r3', label: 'Rep 3 · 400 m · 1:53 @ 7.9 mph · computed · HR 161/185', fields: ['distance', 'time', 'avgHr', 'notes'] },
          { id: 'j3', label: 'Rest 3 · total 1:23 (60 s + 0:23 from 136 s lap)', fields: ['time', 'notes'] },
          { id: 'r4', label: 'Rep 4 · 400 m · 1:53 @ 7.9 mph · computed · HR 163/187', fields: ['distance', 'time', 'avgHr', 'notes'] },
          { id: 'j4', label: 'Rest 4 · total 1:26 (60 s + 0:26 from 139 s lap)', fields: ['time', 'notes'] },
          { id: 'r5', label: 'Rep 5 · 400 m · 1:53 @ 7.9 mph · computed · HR 157/188', fields: ['distance', 'time', 'avgHr', 'notes'] },
          { id: 'j5', label: 'Rest 5 · total 2:04 (60 s + 1:04 from 177 s lap)', fields: ['time', 'notes'] },
          { id: 'r6', label: 'Rep 6 · 400 m · 1:56 @ 7.7 mph (12.4 km/h, ~4:51/km, ~7:48/mi) · computed · HR 158/189', fields: ['distance', 'time', 'avgHr', 'notes'] },
          { id: 'j6', label: 'Rest 6 · total 2:11 (60 s + 1:11 from 187 s lap)', fields: ['time', 'notes'] },
          { id: 'r7', label: 'Rep 7 · 400 m · 1:56 @ 7.7 mph · computed · HR 150/189', fields: ['distance', 'time', 'avgHr', 'notes'] },
          { id: 'j7', label: 'Rest 7 · total 3:21 (60 s + 2:21 from 257 s lap)', fields: ['time', 'notes'] },
          { id: 'r8', label: 'Rep 8 · not done · stopped at 7', fields: ['notes'] },
          { id: 'lb', label: 'Leaderboard · 7.86 mph (7.859 mph; 12.65 km/h; 4:45/km; 7:38/mi) · 7 × 400 m in 13:17', fields: ['time', 'notes'] },
        ],
      },
      {
        id: 'cd', title: 'Cooldown (Garmin)', meta: 'Done · 1.00 km 9:26/km (HR 146/157) · plus tiny laps 63 m/34 s and 65 m/33 s',
        cues: 'Garmin lap 19 cooldown, unchanged. Laps 20/21 are tiny end laps.',
        sets: [{ id: 'cd1', label: 'Cooldown · 1.00 km · 9:26/km (15:10/mi) · HR 146/157', fields: ['distance', 'time', 'avgHr', 'notes'] }],
      },
      {
        id: 'g', title: 'Garmin totals (unchanged)', meta: '5.35 km / 3.32 mi · 52:56 · moving 38:12 · HR 145/189 · 681 kcal · G 25209122991',
        cues: 'Session totals kept as recorded: 5.35 km / 3.32 mi, total 52:56, moving 38:12, overall 9:53/km (15:55/mi, 3.77 mph), HR avg 145 / max 189 (chest strap, max HR 200), 681 kcal, +6 m. Coach zones (Z1 100–118, Z2 119–138, Z3 139–158, Z4 159–178, Z5 179+): Z1 4:13 · Z2 19:10 · Z3 14:18 · Z4 8:31 · Z5 6:15.',
        sets: [{ id: 'gt', label: 'Totals · 5.35 km / 3.32 mi · 52:56 · HR 145/189 · Z1 4:13 · Z2 19:10 · Z3 14:18 · Z4 8:31 · Z5 6:15 · 681 kcal', fields: ['distance', 'time', 'avgHr', 'notes'] }],
      },
    ],
  };

  ['w7_sat'].forEach(id => {
    SESSIONS[id] = {
      name: 'Awaiting screenshots',
      blocks: [{
        id: 'tbd', title: 'Session not added yet', meta: 'Added once the coach app screenshot comes in · notes only for now · no Garmin activity on 11/28',
        sets: [{ id: 'tbd1', label: 'Notes', fields: ['notes'] }],
      }],
    };
  });

  // Sun 11/29 · Week 7 Tempo Conditioning (Run Option). Treadmill 0%. Garmin 25239124498.
  SESSIONS.w7_sun = {
    name: 'Tempo Conditioning',
    modality: true,
    duration: 'Done 11/29 · treadmill 0% · start 10:25 AM PT · 5.42 km / 3.37 mi · 47:24 · moving 45:02 · HR 137/156 · LB 8:02/km (12:55/mi, 4.64 mph) over 24 min · AM weigh-in 243.7 lb · G 25239124498',
    blocksRun: [
      {
        id: 'wu', title: 'A. Tempo Conditioning (Run Option) · Easy Run', meta: '✓ Done 11/29 · 10:00 · 1.154 km · 8:40/km (13:57/mi) · HR 121/129',
        cues: 'Done 11/29 on a treadmill at 0% incline, start 10:25 AM PT. Garmin laps 1–2 are the 10 min easy: 1.00 km in 8:41 (HR 120/129) + 0.154 km in 1:19 (HR 126/129). Combined 1.154 km in 10:00 · 8:40/km (13:57/mi, 4.30 mph) · HR 121 avg / 129 max (Z2). A 1:26 pause fell inside the first km (lap 1 elapsed 10:07 vs duration 8:41); session elapsed is 48:50 vs duration 47:24.',
        sets: [
          { id: 'wu10', label: '10 min easy · done 10:00 · 1.154 km · 8:40/km (13:57/mi) · HR 121/129', fields: ['distance', 'time', 'avgHr', 'notes'] },
        ],
      },
      {
        id: 'tempo', title: 'Tempo Run', meta: '✓ Done 11/29 · 10 / 8 / 6 min · LB 8:02/km (12:55/mi, 4.64 mph) · work HR 141/143/144 (Z3)',
        cues: 'Prescription: 10 / 8 / 6 min at a comfortable moderate effort with 90 s easy jog between. Garmin work blocks (wkt steps) landed exactly on 10:00 / 8:00 / 6:00. Tempo 1 (laps 3–4): 1.287 km in 10:00 · 7:46/km (12:30/mi, 4.80 mph) · HR 141/156. Jog 1 (lap 5, REST): 1:32 (planned 90 s) · 84 m · 18:06/km · HR 130/150 · moving 1:05. Tempo 2 (lap 6): 0.976 km in 8:00 · 8:12/km (13:12/mi, 4.55 mph) · HR 143/156. Jog 2 (lap 7, REST): 1:47 (planned 90 s) · 26 m · mostly standing (moving 0:15) · HR 134/152. Tempo 3 (lap 8): 0.726 km in 6:00 · 8:16/km (13:18/mi, 4.51 mph) · HR 144/154. Leaderboard is average pace over the 24 min of work only: 2.989 km / 1.86 mi in 24:00 = 8:02/km (12:55/mi, 4.64 mph). All three work averages were in Z3 (139–158): 141 / 143 / 144; maxes 156 / 156 / 154 stayed in Z3 (under the 158 cap).',
        sets: [
          { id: 't1', label: 'Tempo 1 · done 10:00 · 1.287 km · 7:46/km (12:30/mi, 4.80 mph) · HR 141/156', fields: ['distance', 'time', 'avgHr', 'notes'] },
          { id: 'tr1', label: 'Easy jog 90 s · done 1:32 · 84 m · 18:06/km · HR 130/150', fields: ['time', 'notes'] },
          { id: 't2', label: 'Tempo 2 · done 8:00 · 0.976 km · 8:12/km (13:12/mi, 4.55 mph) · HR 143/156', fields: ['distance', 'time', 'avgHr', 'notes'] },
          { id: 'tr2', label: 'Easy jog 90 s · done 1:47 · 26 m · mostly standing (moving 0:15) · HR 134/152', fields: ['time', 'notes'] },
          { id: 't3', label: 'Tempo 3 · done 6:00 · 0.726 km · 8:16/km (13:18/mi, 4.51 mph) · HR 144/154', fields: ['distance', 'time', 'avgHr', 'notes'] },
          { id: 'lb', label: 'Leaderboard · 8:02/km (12:55/mi, 4.64 mph) · 2.989 km / 1.86 mi in 24:00', fields: ['time', 'notes'] },
        ],
      },
      {
        id: 'cd', title: 'Cool Down', meta: '✓ Done 11/29 · 10:00 · 1.156 km · 8:39/km (13:55/mi) · HR 142/154',
        cues: 'Garmin laps 9–10 are the 10 min easy: 1.00 km in 8:39 (HR 142/154) + 0.156 km in 1:21 (HR 142/145). Combined 1.156 km in 10:00 · 8:39/km (13:55/mi, 4.31 mph) · HR 142 avg / 154 max (still Z3, not fully easy Z2). Tiny end lap 7 m / 5 s, HR 138/140.',
        sets: [{ id: 'cd10', label: 'Cool-down · done 10:00 · 1.156 km · 8:39/km (13:55/mi) · HR 142/154', fields: ['distance', 'time', 'avgHr', 'notes'] }],
      },
      {
        id: 'g', title: 'Garmin totals', meta: '5.42 km / 3.37 mi · 47:24 · moving 45:02 · HR 137/156 · 588 kcal · G 25239124498',
        cues: 'Session totals: 5.42 km / 3.37 mi, total 47:24, moving 45:02, elapsed 48:50 (1:26 pause in the warm-up), overall 8:45/km (14:05/mi, 4.26 mph), HR avg 137 / max 156, 588 kcal, +2 m. Coach zones (Z1 100–118, Z2 119–138, Z3 139–158, Z4 159–178, Z5 179+; Garmin zone boundaries already match): Z1 2:25 · Z2 15:43 · Z3 28:46 · Z4/Z5 0, plus 0:30 below 100. AM weigh-in 243.7 lb (110.5 kg); 7-day AM average 242.45 from 2 readings.',
        sets: [{ id: 'gt', label: 'Totals · 5.42 km / 3.37 mi · 47:24 · HR 137/156 · Z1 2:25 · Z2 15:43 · Z3 28:46 · 588 kcal', fields: ['distance', 'time', 'avgHr', 'notes'] }],
      },
    ],
    blocksRow: [
      {
        id: 'alt_row', title: 'B. Tempo Conditioning (Row Option) · alternative', meta: 'Not used · he ran',
        cues: 'The run option was used on the treadmill at 0%. No row-option details were provided, and none are invented.',
        sets: [{ id: 'altr1', label: 'Notes', fields: ['notes'] }],
      },
    ],
  };

  SESSIONS.w7_fri = {
    name: 'Rest',
    duration: 'Typical rest day',
    blocks: [{
      id: 'rest', title: 'Rest', meta: 'Typical rest day · no session prescribed',
      cues: 'Friday is the typical rest day in this Hybrid week. Thursday interval and weekend tempo cards will be added once their screenshots come in.',
      sets: [{ id: 'rest1', label: 'Rest', fields: ['notes'] }],
    }],
  };



  // —— Week 8 sessions ——
  // Mon 11/30 · Week 8 Full Body 1 (Squat Focused). Partial: warmup done, squat 3 × 2 @ 152 kg (335 lb); B–D skipped (before-work time limit). Garmin 25247173016: Strength, 47.7 min, HR 92/127, 237 kcal.
  SESSIONS.w8_mon = cloneSession('w2_mon');
  (function () {
    const s = SESSIONS.w8_mon;
    const b = id => s.blocks.find(x => x.id === id);
    s.duration = 'Partial · warmup done · squat 3 × 2 @ 152 kg (335 lb), all sets at 335 assumed from Terry\'s reply · B–D skipped (before-work time limit) · Garmin 47.7 min · HR 92/127 · 237 kcal · G 25247173016';
    const wu = b('wu');
    wu.meta = 'Done · circuit · repeat 2x · 1 min bike · 10/10 split stance lunges · 6 reps 90/90 hip switches';
    wu.cues = 'From the Marchon app screenshot (Terry 11/30): 1 min bike, 10/10 split stance lunges, 6 reps 90/90 hip switches, repeat 2x. Warm-up was done. Garmin G 25247173016 logged.';
    wu.sets.forEach((x, i) => { x.label = 'Round ' + (i + 1) + ' · done · bike 1 min · lunges 10/10 · 90/90 hip switches x6'; });
    const bs = b('bs');
    bs.sets = bs.sets.slice(0, 3);
    bs.meta = 'Partial · straight sets · 3 × 2 @ 152 kg (335 lb) · 2 min rest · all sets at 335 assumed from Terry\'s reply';
    bs.cues = 'From the Marchon app screenshot (Terry 11/30): straight sets, 3 sets of 2 reps, 2 min rest, at about 3RM weight. Actuals: 3 × 2 @ 152 kg (335 lb). All three sets at 335 is assumed from Terry\'s reply "335"; per-set loads were not listed separately. That load matches last Monday\'s (11/23) top set of 335 lb. The 11/23 top set remains unconfirmed as a 3RM, so this is logged as 3 × 2 at 152 kg (335 lb), not as a confirmed 3RM. B–D were skipped because of a before-work time limit (Terry said B–E; this week\'s card lists A–D only, with no E). Garmin G 25247173016 logged.';
    bs.sets[0].label = 'Set 1 · done 2 @ 152 kg (335 lb) · assumed from Terry\'s reply';
    bs.sets[1].label = 'Set 2 · done 2 @ 152 kg (335 lb) · assumed from Terry\'s reply';
    bs.sets[2].label = 'Set 3 · done 2 @ 152 kg (335 lb) · assumed from Terry\'s reply';
    const pp = b('pp');
    pp.meta = 'Skipped 11/30 (before-work time limit) · superset · 3 sets · Weighted Push Up 5–8 · Cable Seated Row 5–8';
    pp.cues = 'Skipped 11/30 because of a before-work time limit. From the Marchon app screenshot: 3 supersets of weighted push-up 5–8 and cable seated row 5–8. No loads or reps were logged, and none are invented.';
    pp.sets.forEach((x) => {
      if (x.id.startsWith('pu')) x.label = x.id.replace('pu', 'Weighted Push Up ') + ' · 5–8 · skipped';
      if (x.id.startsWith('csr')) x.label = x.id.replace('csr', 'Cable Seated Row ') + ' · 5–8 · skipped';
    });
    const gl = b('gl');
    gl.meta = 'Skipped 11/30 (before-work time limit) · Barbell Hip Thrust · 3 × 6–8';
    gl.cues = 'Skipped 11/30 because of a before-work time limit. From the Marchon app screenshot: barbell hip thrust, 3 sets of 6–8. No loads or reps were logged, and none are invented.';
    gl.sets.forEach((x, i) => { x.label = 'Hip Thrust ' + (i + 1) + ' · 6–8 · skipped'; });
    const fin = b('fin');
    fin.meta = 'Skipped 11/30 (before-work time limit) · circuit · repeat 3x · EZ-bar preacher curl 5–10 · cable rope pushdown 5–10 · cable rope crunch 5–10';
    fin.cues = 'Skipped 11/30 because of a before-work time limit. From the Marchon app screenshot: 3 rounds of EZ-bar preacher curl 5–10, cable rope pushdown 5–10, and cable rope crunch 5–10. Terry said B–E were skipped; this week\'s card lists A–D only, with no E. No loads or reps were logged, and none are invented.';
    fin.sets.forEach(x => {
      x.label = x.label
        .replace('Ez Bar Preacher Curl · 10–15', 'EZ-bar preacher curl · 5–10 · skipped')
        .replace('Cable Rope Push Down · 10–15', 'Cable rope pushdown · 5–10 · skipped')
        .replace('Rope Cable Crunch · 10–15', 'Cable rope crunch · 5–10 · skipped');
    });
    s.blocks.push({
      id: 'g', title: 'Garmin totals', meta: 'Strength · 47:42 · moving 22:49 · HR 92/127 · 237 kcal · G 25247173016',
      cues: 'Garmin Strength G 25247173016, start 08:14:24 PT (16:14:24 UTC). Total 47:42 (2859.6 s), moving 22:49 (1368.6 s), 237 kcal (active 160, BMR 77), HR avg 92 / max 127. Coach zones (Z1 100–118, Z2 119–138, Z3 139–158, Z4 159–178, Z5 179+) from HR samples: below Z1 (<100) 33.6 min, Z1 11.8 min, Z2 2.3 min, Z3–Z5 0. Garmin zones (Z1 97+, Z2 116+, Z3 136+): Z1 12.1 min, Z2 3.9 min, Z3–Z5 0.',
      sets: [{ id: 'gt', label: 'Totals · 47:42 · HR 92/127 · below Z1 33.6 min · Z1 11.8 min · Z2 2.3 min · 237 kcal', fields: ['time', 'avgHr', 'notes'] }],
    });
  })();



  ['w8_tue', 'w8_wed'].forEach(id => {
    const day = id === 'w8_tue' ? 'Tue 12/01' : 'Wed 12/02';
    SESSIONS[id] = {
      name: 'Not added yet',
      duration: 'No session logged. No Garmin activity found for ' + day + '.',
      blocks: [{
        id: 'tbd', title: 'Session not added yet', meta: 'No Marchon card received · not inventing a workout · no Garmin activity on ' + day,
        cues: 'Checked at the 12/03 pull: no Garmin activity for ' + day + ', and nothing is logged in the tracker. Not marked skipped.',
        sets: [{ id: 'tbd1', label: 'Notes', fields: ['notes'] }],
      }],
    };
  });

  // Thu 12/03 · Week 8 Interval Conditioning (Run Option). Treadmill 0%. Garmin 25280033438 synced.
  SESSIONS.w8_thu = {
    name: 'Interval Conditioning',
    modality: true,
    duration: 'Done 12/03 · treadmill 0% · WU 18 min (not 20) · 5 × 200 m · LB 7.98 mph (4:40/km, 7:31/mi) over 1,000 m in 4:40 · rep 5 assumed 8.0, unconfirmed · CD 10 min easy · Garmin 2.83 km · 32:34 · HR 134/174 · 388 kcal · G 25280033438',
    blocksRun: [
      {
        id: 'wu', title: 'A. Interval Conditioning (Run Option) · Easy Run', meta: 'Done 12/03 · 18 min (prescribed 20) · treadmill 0%',
        cues: 'Done 12/03 on a treadmill at 0% incline. Terry: warm-up was 18 min, not the prescribed 20. Garmin G 25280033438 total 2.83 km in 32:34 (watch-estimated treadmill distance); warm-up lap 1: 1000 m in 9:15 (9:15/km, 14:53/mi), HR 124/132; lap 2: 981 m, HR 130/133.',
        sets: [
          { id: 'wu18', label: 'Easy warm-up · done 18:00 (prescribed 20) · treadmill 0% · distance/HR pending Garmin', fields: ['time', 'notes'] },
        ],
      },
      {
        id: 'reps', title: 'Intervals · 5 × 200 m', meta: '✓ Done 12/03 · treadmill 0% · LB 7.98 mph (4:40/km, 7:31/mi) · rep 5 assumed 8.0, unconfirmed',
        cues: 'From the Marchon app screenshot (Terry 12/03): 5 × 200 m at test pace minus 5–10 s/km (race pace) with 1:30 easy jog rest, then straight into the cooldown. Test pace is 4:49/km (Oct 15 10-min TT), so the target window is 4:39–4:44/km. Coach: 90 s walk/jog recovery only, then straight into the cooldown. Leaderboard is average pace across the five 200 m efforts only (recoveries, warm-up, and cooldown excluded). Treadmill speeds are the source of truth for rep pace; each rep ends when he finishes 200 m; any extra time inside a lap before starting the effort is rest, not run. Actuals (Terry): rep 1 at 7.9 mph (12.71 km/h, 4:43/km, ~7:36/mi), 200 m in 56.6 s (0:57); reps 2–4 at 8.0 mph (12.87 km/h, 4:40/km, 7:30/mi), 200 m in 55.9 s (0:56). Rep 5 speed was not reported; the plan was 8.0, so it is logged as assumed 8.0, unconfirmed. Both 7.9 and 8.0 sit in the 4:39–4:44/km window. Prescribed recoveries are 1:30 easy jog after reps 1–4; actual rest times are pending Garmin. Leaderboard (distance-weighted, all reps 200 m), including the assumed rep 5: 1,000 m in 4:40 (280 s; exactly 280.3 s) = 7.98 mph (12.84 km/h; 4:40/km; 7:31/mi).',
        sets: [
          { id: 'r1', label: 'Rep 1 · 200 m · 0:57 (56.6 s) @ 7.9 mph (12.71 km/h, 4:43/km, ~7:36/mi) · computed from belt speed', fields: ['distance', 'time', 'notes'] },
          { id: 'j1', label: 'Rest 1 · prescribed 1:30 easy jog · actual pending Garmin', fields: ['time', 'notes'] },
          { id: 'r2', label: 'Rep 2 · 200 m · 0:56 (55.9 s) @ 8.0 mph (12.87 km/h, 4:40/km, 7:30/mi) · computed from belt speed', fields: ['distance', 'time', 'notes'] },
          { id: 'j2', label: 'Rest 2 · prescribed 1:30 easy jog · actual pending Garmin', fields: ['time', 'notes'] },
          { id: 'r3', label: 'Rep 3 · 200 m · 0:56 (55.9 s) @ 8.0 mph · computed from belt speed', fields: ['distance', 'time', 'notes'] },
          { id: 'j3', label: 'Rest 3 · prescribed 1:30 easy jog · actual pending Garmin', fields: ['time', 'notes'] },
          { id: 'r4', label: 'Rep 4 · 200 m · 0:56 (55.9 s) @ 8.0 mph · computed from belt speed', fields: ['distance', 'time', 'notes'] },
          { id: 'j4', label: 'Rest 4 · prescribed 1:30 easy jog · actual pending Garmin · then next rep (not cooldown)', fields: ['time', 'notes'] },
          { id: 'r5', label: 'Rep 5 · 200 m · 0:56 (55.9 s) @ assumed 8.0 mph, unconfirmed (plan was 8.0) · 4:40/km, 7:30/mi', fields: ['distance', 'time', 'notes'] },
          { id: 'j5', label: 'After rep 5 · no recovery · card says straight into the cooldown', fields: ['notes'] },
          { id: 'lb', label: 'Leaderboard · 7.98 mph (12.84 km/h; 4:40/km; 7:31/mi) · 5 × 200 m in 4:40 · rep 5 assumed', fields: ['time', 'notes'] },
        ],
      },
      {
        id: 'cd', title: 'Cool Down', meta: '10 min easy run · reported in chat · Garmin not synced, so not marked cut short',
        cues: 'Terry: then a 10 min easy cooldown, and he left right after. Garmin has not synced, so this is not marked cut short. Distance, pace, and HR pending Garmin.',
        sets: [{ id: 'cd10', label: 'Cool-down · 10 min easy run · reported in chat · distance/HR pending Garmin', fields: ['time', 'notes'] }],
      },
      {
        id: 'g', title: 'Garmin totals', meta: 'Treadmill Running · 2.83 km · 32:34 · moving 23:22 · HR 134/174 · 388 kcal · G 25280033438',
        cues: 'Garmin Treadmill Running G 25280033438, start 07:05:59 PT (15:05:59 UTC). Total 2.83 km (1.76 mi) in 32:34 elapsed, moving 23:22, 388 kcal, HR avg 134 / max 174 (chest strap). Avg speed 1.449 m/s = 5.21 km/h = 3.24 mph = 11:30/km = 18:31/mi (distance/elapsed); distance/moving = 8:15/km, 13:17/mi. Zones: Z1 2:48, Z2 21:46, Z3 3:49, Z4 3:54, Z5 0:00. Laps (m / s / avg-max HR): 1) 1000/555.1/124-132 warm-up (9:15/km, 14:53/mi); 2) 981/548.8/130-133 (9:19/km, 15:00/mi); 3) 167/59.2/149-165; 4) 2/93.6/137-166 rest; 5) 158/60.4/146-170; 6) 0/99.6/140-170 rest; 7) 158/56.3/145-171; 8) 9/94.1/146-172 rest; 9) 139/55.6/148-174; 10) 12/91.4/148-174 rest; 11) 131/55.9/148-171; 12) 75/184.6/132-174 cooldown tail. Rep laps avg HR 149/146/145/148/148, max 165-174. Garmin treadmill distance is watch-estimated and does not match the treadmill 200 m reps, so treadmill speeds remain the source of truth for rep pace; Garmin adds HR, zones, durations.',
        sets: [{ id: 'gt', label: 'Totals · 32:34 · 2.83 km · HR 134/174 · Z1 2:48 · Z2 21:46 · Z3 3:49 · Z4 3:54 · 388 kcal', fields: ['time', 'avgHr', 'notes'] }],
      },
    ],
    blocksRow: [
      {
        id: 'alt_row', title: 'B. Interval Conditioning (Row Option) · alternative', meta: 'Not used · he ran',
        cues: 'The run option was used on the treadmill at 0%. No row-option details were provided, and none are invented.',
        sets: [{ id: 'altr1', label: 'Notes', fields: ['notes'] }],
      },
    ],
  };



  // Mon 12/07 · Week 9 · Garmin treadmill run. No Marchon card received; not inventing a prescription.
  SESSIONS.w9_mon = {
    name: 'Treadmill run',
    duration: 'Garmin 12/07 · start 7:40 PM PT · 3.33 km / 2.07 mi · 30:05 elapsed (moving 29:50) · 9:02/km (14:33/mi, 6.64 km/h, 4.12 mph) · HR 128/142 · 346 kcal · G 25326877194 · no Marchon card received',
    blocks: [
      {
        id: 'g', title: 'Garmin totals', meta: 'Treadmill Running · 3.33 km / 2.07 mi · 30:05 · moving 29:50 · HR 128/142 · 346 kcal · G 25326877194',
        cues: 'Garmin Treadmill Running G 25326877194, start 7:40:07 PM PT (03:40:07 UTC Dec 8). Total 3.33 km (2.07 mi) in 30:05 elapsed, moving 29:50, 346 kcal, HR avg 128 / max 142 (chest strap). Elapsed pace 9:02/km · 14:33/mi · 6.64 km/h · 4.12 mph. Moving pace 8:58/km · 14:26/mi · 6.69 km/h · 4.16 mph. Zones (chest strap, Garmin-set: Z1 100–118, Z2 119–138, Z3 139–158, Z4 159–178, Z5 179+): Z1 1:31 · Z2 27:21 · Z3 0:59 · Z4 0:00 · Z5 0:00. Laps (elapsed): 1) 1.00 km in 9:23 (9:23/km, 15:07/mi, 6.39 km/h, 3.97 mph) HR 119/126; 2) 0.07 km in 0:41 (9:07/km, 14:40/mi, 6.58 km/h, 4.09 mph) HR 122/125; 3) 1.00 km in 8:49 (8:49/km, 14:11/mi, 6.81 km/h, 4.23 mph) HR 129/137; 4) 1.00 km in 8:52 (8:52/km, 14:16/mi, 6.77 km/h, 4.21 mph) HR 135/142; 5) 0.25 km in 2:20 (9:15/km, 14:53/mi, 6.49 km/h, 4.03 mph) HR 136/139. No Marchon card for Week 9 Monday is logged, so this is the Garmin run only and is not matched to a named prescription. By heart rate it was easy: avg 128 is Z2, max 142, about 92% of zone time in Z2, only 0:59 in Z3. Easy/base days are RPE 4–5, and low to mid 140s HR is fine.',
        sets: [
          { id: 'l1', label: 'Lap 1 · 1.00 km · 9:23 · 9:23/km (15:07/mi, 3.97 mph) · HR 119/126', fields: ['distance', 'time', 'avgHr', 'notes'] },
          { id: 'l2', label: 'Lap 2 · 0.07 km · 0:41 · 9:07/km (14:40/mi, 4.09 mph) · HR 122/125', fields: ['distance', 'time', 'avgHr', 'notes'] },
          { id: 'l3', label: 'Lap 3 · 1.00 km · 8:49 · 8:49/km (14:11/mi, 4.23 mph) · HR 129/137', fields: ['distance', 'time', 'avgHr', 'notes'] },
          { id: 'l4', label: 'Lap 4 · 1.00 km · 8:52 · 8:52/km (14:16/mi, 4.21 mph) · HR 135/142', fields: ['distance', 'time', 'avgHr', 'notes'] },
          { id: 'l5', label: 'Lap 5 · 0.25 km · 2:20 · 9:15/km (14:53/mi, 4.03 mph) · HR 136/139', fields: ['distance', 'time', 'avgHr', 'notes'] },
          { id: 'gt', label: 'Totals · 30:05 · 3.33 km / 2.07 mi · 9:02/km (14:33/mi, 4.12 mph) · HR 128/142 · Z1 1:31 · Z2 27:21 · Z3 0:59 · 346 kcal', fields: ['time', 'avgHr', 'notes'] },
        ],
      },
    ],
  };

  // Tue 12/08 · Week 9 · Garmin Strength Training. No Marchon card received; not inventing a prescription.
  SESSIONS.w9_tue = {
    name: 'Strength Training',
    duration: 'Garmin 12/08 · start 7:29 PM PT · Strength Training · 44:32 elapsed (moving 21:12) · 10 sets / 75 reps · HR 100/138 · Z1 15:30 · Z2 8:41 · Z3 0:07 · Z4 0 · Z5 0 · 297 kcal · G 25338351858 · exercises/weights not identified · no Marchon card received',
    blocks: [
      {
        id: 'g', title: 'Garmin totals', meta: 'Strength Training · 44:32 · moving 21:12 · 10 sets / 75 reps · HR 100/138 · 297 kcal · G 25338351858',
        cues: 'Garmin Strength Training G 25338351858, start 7:29:54 PM PT (03:29:54 UTC Dec 9). 44:32 elapsed (2672 s), moving 21:12, 297 kcal, HR avg 100 / max 138 (chest strap, max HR 200). Zones (Z1 100-118, Z2 119-138, Z3 139-158, Z4 159+): Z1 15:30 - Z2 8:41 - Z3 0:07 - Z4 0 - Z5 0. 10 sets, 75 reps; Garmin did not identify exercises or weights (names null; set guesses are low-confidence). No Marchon card for Week 9 Tuesday is logged, so no prescription is invented and nothing is compared to intent. Low HR is normal for strength.',
        sets: [
          { id: 's1', label: 'Set 1 · 21 reps · 278 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's2', label: 'Set 2 · 6 reps · 133 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's3', label: 'Set 3 · 3 reps · 89 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's4', label: 'Set 4 · 4 reps · 89 s · Garmin guess: barbell deadlift (84%) · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's5', label: 'Set 5 · 7 reps · 88 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's6', label: 'Set 6 · 5 reps · 69 s · Garmin guess: barbell deadlift (75%) · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's7', label: 'Set 7 · 4 reps · 293 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's8', label: 'Set 8 · 10 reps · 61 s · Garmin guess: push-up/bench dip (70%) · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's9', label: 'Set 9 · 10 reps · 67 s · Garmin guess: push-up/bench dip (60%) · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's10', label: 'Set 10 · 5 reps · 105 s · Garmin guess: push-up/bench dip (80%) · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 'gt', label: 'Totals · 44:32 · 10 sets / 75 reps · HR 100/138 · Z1 15:30 · Z2 8:41 · Z3 0:07 · 297 kcal', fields: ['time', 'avgHr', 'notes'] },
        ],
      },
    ],
  };

  // Wed 12/09 · Week 9 · Garmin Strength Training. No Marchon card received; not inventing a prescription.
  SESSIONS.w9_wed = {
    name: 'Strength Training',
    duration: 'Garmin 12/09 · start 7:21 PM PT · Strength Training · 42:50 elapsed (moving 20:01) · 8 sets / 133 reps · HR 90/151 · Z1 7:08 · Z2 3:00 · Z3 1:15 · Z4 0 · Z5 0 · 228 kcal · G 25348884831 · exercises/weights not identified · no Marchon card received',
    blocks: [
      {
        id: 'g', title: 'Garmin totals', meta: 'Strength Training · 42:50 · moving 20:01 · 8 sets / 133 reps · HR 90/151 · 228 kcal · G 25348884831',
        cues: 'Garmin Strength Training G 25348884831, start 7:21:52 PM PT (03:21:52 UTC Dec 10). 42:50 elapsed (2570 s), moving 20:01, 228 kcal, HR avg 90 / max 151 (chest strap, max HR 200). Zones (Garmin time in zone): Z1 7:08 - Z2 3:00 - Z3 1:15 - Z4 0 - Z5 0. 8 sets, 133 reps; Garmin did not identify most exercises or weights (set guesses are low-confidence). No Marchon card for Week 9 Wednesday is logged, so no prescription is invented and nothing is compared to intent. Low HR is normal for strength.',
        sets: [
          { id: 's1', label: 'Set 1 · 32 reps · 462 s · Garmin guess: lateral raise (99%) · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's2', label: 'Set 2 · 8 reps · 24 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's3', label: 'Set 3 · 3 reps · 22 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's4', label: 'Set 4 · 12 reps · 113 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's5', label: 'Set 5 · 7 reps · 321 s · Garmin guess: bench press (64%) · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's6', label: 'Set 6 · 24 reps · 84 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's7', label: 'Set 7 · 23 reps · 80 s · Garmin guess: deadlift (64%) · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's8', label: 'Set 8 · 24 reps · 96 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 'gt', label: 'Totals · 42:50 · 8 sets / 133 reps · HR 90/151 · Z1 7:08 · Z2 3:00 · Z3 1:15 · 228 kcal', fields: ['time', 'avgHr', 'notes'] },
        ],
      },
    ],
  };

  // Thu 12/10 · Week 9 · two Garmin runs. No Marchon card received; not inventing a prescription.
  SESSIONS.w9_thu = {
    name: 'Two runs',
    duration: 'Garmin 12/10 · two runs · A 6:48 PM PT 1.93 km / 1.20 mi · 17:00 · 8:49/km (14:12/mi, 4.23 mph) · HR 124/133 · Z1 1:14 · Z2 15:23 · 191 kcal · G 25358706207 · B 7:08 PM PT 0.92 km / 0.57 mi · 5:19 · 5:48/km (9:19/mi, 6.44 mph) · HR 165/181 · Z4 2:33 · Z5 1:39 · 91 kcal · G 25358735880 · no Marchon card received',
    blocks: [
      {
        id: 'a', title: 'Run A · easy', meta: 'Running · 1.93 km / 1.20 mi · 17:00 · 8:49/km · HR 124/133 · 191 kcal · G 25358706207',
        cues: 'Garmin Running G 25358706207, start 6:48 PM PT. 1.93 km (1.20 mi) in 17:00 (1020 s), 191 kcal, HR avg 124 / max 133 (chest strap, max HR 200). Pace 8:49/km · 14:12/mi · 4.23 mph. Zones: Z1 1:14 · Z2 15:23 · Z3 0 · Z4 0 · Z5 0. Easy, solidly Z2, well within easy RPE 4-5 range. No Marchon card for Week 9 Thursday is logged, so no prescription is invented.',
        sets: [
          { id: 'a1', label: 'Lap 1 · 1.00 km · 8:28 · 8:28/km (13:38/mi) · HR 121/129', fields: ['distance', 'time', 'avgHr', 'notes'] },
          { id: 'a2', label: 'Lap 2 · 0.93 km · 8:32 · 9:10/km (14:46/mi) · HR 127/133', fields: ['distance', 'time', 'avgHr', 'notes'] },
          { id: 'at', label: 'Totals · 17:00 · 1.93 km / 1.20 mi · 8:49/km (14:12/mi, 4.23 mph) · HR 124/133 · Z1 1:14 · Z2 15:23 · 191 kcal', fields: ['time', 'avgHr', 'notes'] },
        ],
      },
      {
        id: 'b', title: 'Run B · hard short effort', meta: 'Running · 0.92 km / 0.57 mi · 5:19 · 5:48/km · HR 165/181 · 91 kcal · G 25358735880',
        cues: 'Garmin Running G 25358735880, start 7:08 PM PT (20 min after Run A ended). 0.92 km (0.57 mi) in 5:19 (319 s), 91 kcal, HR avg 165 / max 181. Pace 5:48/km · 9:19/mi · 6.44 mph. Zones: Z1 0:18 · Z2 0:11 · Z3 0:31 · Z4 2:33 · Z5 1:39. Hard short effort (Z4/Z5), not an easy/tempo session; intent unknown. No Marchon card received.',
        sets: [
          { id: 'b1', label: 'Lap 1 · 0.92 km · 5:19 · 5:48/km (9:19/mi, 6.44 mph) · HR 165/181', fields: ['distance', 'time', 'avgHr', 'notes'] },
        ],
      },
    ],
  };

  // Mon 12/14 · Week 10 · Garmin Strength Training. No Marchon card received; not inventing a prescription.
  SESSIONS.w10_mon = {
    name: 'Strength Training',
    duration: 'Garmin 12/14 · start 6:37 PM PT · Strength Training · 52:13 elapsed (moving 20:02) · 12 sets / 82 reps · HR 99/138 · Z1 20:03 · Z2 5:29 · Z3 0 · Z4 0 · Z5 0 · 349 kcal · G 25398876483 · exercises/weights not identified · no Marchon card received',
    blocks: [
      {
        id: 'g', title: 'Garmin totals', meta: 'Strength Training · 52:13 · moving 20:02 · 12 sets / 82 reps · HR 99/138 · 349 kcal · G 25398876483',
        cues: 'Garmin Strength Training G 25398876483, start 6:37:07 PM PT (02:37:07 UTC Dec 15). 52:13 elapsed (3133 s), moving 20:02, 349 kcal, HR avg 99 / max 138 (chest strap, max HR 200). Zones (from HR stream): Z1 20:03 - Z2 5:29 - Z3 0 - Z4 0 - Z5 0 (below Z1 26:41). 12 sets, 82 reps; Garmin did not identify most exercises or weights (set guesses are low-confidence). No Marchon card for Week 10 Monday is logged, so no prescription is invented and nothing is compared to intent. Low HR is normal for strength.',
        sets: [
          { id: 's1', label: 'Set 1 · 9 reps · 354 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's2', label: 'Set 2 · 6 reps · 127 s · Garmin guess: squat (60%) · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's3', label: 'Set 3 · 4 reps · 30 s · Garmin guess: squat (75%) · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's4', label: 'Set 4 · 3 reps · 52 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's5', label: 'Set 5 · 4 reps · 59 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's6', label: 'Set 6 · 7 reps · 57 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's7', label: 'Set 7 · 5 reps · 106 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's8', label: 'Set 8 · 16 reps · 63 s · Garmin guess: row (70%) · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's9', label: 'Set 9 · 0 reps · 30 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's10', label: 'Set 10 · 8 reps · 135 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's11', label: 'Set 11 · 11 reps · 80 s · Garmin guess: curl · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's12', label: 'Set 12 · 9 reps · 109 s · Garmin guess: curl · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 'gt', label: 'Totals · 52:13 · 12 sets / 82 reps · HR 99/138 · Z1 20:03 · Z2 5:29 · 349 kcal', fields: ['time', 'avgHr', 'notes'] },
        ],
      },
    ],
  };

  // Week 2 Mon 10/19 actuals (applied after later weeks clone the w2_mon template).
  (function () {
    const s = SESSIONS.w2_mon;
    const bs = s.blocks.find(x => x.id === 'bs');
    s.duration = 'Done 10/19 · squat 4 × 6 @ 100 kg (220 lb) · barefoot, hotel · confirmed by Marchon history 11/23';
    bs.meta = 'Done 10/19 · 4 × 6 @ 100 kg (220 lb) · confirmed by Marchon history 11/23';
    bs.cues = 'Done 10/19: 4 × 6 @ 100 kg (220 lb), confirmed by Marchon history 11/23. Barefoot, hotel. That history also showed another 4 × 6 @ 100 kg whose date was unclear (possibly Oct 26 or Nov 2); only this dated Oct 19 session was used as a new confirmation. Oct 26 already has 4 × 6 @ 100 kg logged on the Freedom Rack, and Nov 2 was left unchanged (4 × 5 at 102.1 / 111.1 / 120.2 / 120.2 kg). Hotel swap (not used): goblet / DB front squat 4x8–10.';
    bs.sets.forEach((x, i) => { x.label = 'Set ' + (i + 1) + ' · done 6 @ 100 kg (220 lb)'; });
  })();




  // Wed 12/23 · Week 11 · Garmin Interval Conditioning G 25488757459. Watch workout is Hybrid Interval Conditioning.
  SESSIONS.w11_wed = {
    name: 'Interval Conditioning',
    duration: 'Garmin 12/23 · start 3:24 PM PT · outdoor San Francisco · 7.60 km / 4.72 mi · 54:50 timer (elapsed 55:36, moving 54:29) · 7:13/km (11:36/mi, 8.32 km/h, 5.17 mph) · HR 156/191 · below Z1 0:10 · Z1 1:03 · Z2 11:52 · Z3 16:06 · Z4 14:32 · Z5 11:05 · 773 kcal · G 25488757459 · 3 rounds of 3/2/1 min descending intervals',
    blocks: [
      {
        id: 'plan', title: 'Watch workout · Hybrid Interval Conditioning', meta: 'Pogo 1-2 reps · 10 min easy warm-up · 3x descending 3/2/1 min · 9 min easy cool-down',
        cues: 'From the Garmin workout attached to this activity (Hybrid: Interval Conditioning). Running option: Pogo Jump Series 1-2 reps. Warm up 10 min easy. Descending intervals repeat 3x: 3 min threshold, 2 min easy, 2 min VO2 max, 2 min easy, 1 min VO2 max, 2 min easy. Cool down 9 min easy. Bike option was not used.',
        sets: [
          { id: 'p1', label: 'Prescription · Pogo Jump Series 1-2 reps, then 10 min easy warm-up', fields: ['notes'] },
          { id: 'p2', label: 'Prescription · 3 rounds: 3 min threshold / 2 min easy / 2 min VO2 max / 2 min easy / 1 min VO2 max / 2 min easy', fields: ['notes'] },
          { id: 'p3', label: 'Prescription · 9 min easy cool-down', fields: ['notes'] },
        ],
      },
      {
        id: 'g', title: 'Garmin totals', meta: 'Outdoor run · 7.60 km / 4.72 mi · 54:50 · HR 156/191 · 773 kcal · G 25488757459',
        cues: 'Garmin running G 25488757459, "San Francisco - Hybrid: Interval Conditioning -", start 3:24:07 PM PT (23:24:07 UTC). 7.60 km (4.72 mi) in 54:50 timer (3290 s; elapsed 55:36; moving 54:29), 773 kcal (BMR 85). Timer pace 7:13/km (11:36/mi, 8.32 km/h, 5.17 mph); moving pace 7:10/km (11:32/mi, 8.37 km/h, 5.20 mph). HR avg 156 / max 191 / min 93 (chest strap, max HR 200). Zones (Garmin; Z1 100-118, Z2 119-138, Z3 139-158, Z4 159-178, Z5 179+): below 100 0:10 - Z1 1:03 - Z2 11:52 - Z3 16:06 - Z4 14:32 - Z5 11:05. All 3 rounds completed. Work reps together 3.84 km in 18:00, 4:42/km (7:33/mi, 12.79 km/h, 7.95 mph). Intervals are the hard day: work reps were in Z4-Z5. The 3 min threshold reps climbed from avg HR 161 to 174 to 180. Cool-down was 8:17 vs 9 min prescribed, HR around 157 (Z3).',
        sets: [
          { id: 'l1', label: 'Pogo · 0:31 · 62 m · HR 106/118', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l2', label: 'Pogo · 0:01 · HR 116/116', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l3', label: 'Warm-up · 1.00 km · 7:35 · 7:35/km (12:13/mi, 7.91 km/h, 4.91 mph) · HR 130/154', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l4', label: 'Warm-up · 0.28 km · 2:25 timer (elapsed 3:11, about 46 s paused) · 8:39/km (13:56/mi, 6.93 km/h, 4.31 mph) · HR 130/147', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l5', label: 'R1 · 3 min threshold · 0.64 km · 4:39/km (7:29/mi, 12.89 km/h, 8.01 mph) · HR 161/173', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l6', label: 'Recovery · 2 min · 0.19 km · 10:19/km (16:36/mi, 5.82 km/h, 3.61 mph) · HR 144/174', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l7', label: 'R1 · 2 min VO2 · 0.45 km · 4:29/km (7:12/mi, 13.40 km/h, 8.33 mph) · HR 170/184', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l8', label: 'Recovery · 2 min · 0.15 km · 13:09/km (21:10/mi, 4.56 km/h, 2.83 mph) · HR 154/184', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l9', label: 'R1 · 1 min VO2 · 0.23 km · 4:17/km (6:53/mi, 14.03 km/h, 8.72 mph) · HR 162/180', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l10', label: 'Recovery · 2 min · 0.15 km · 13:21/km (21:29/mi, 4.49 km/h, 2.79 mph) · HR 151/182', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l11', label: 'R2 · 3 min threshold · 0.59 km · 5:03/km (8:08/mi, 11.88 km/h, 7.38 mph) · HR 174/187', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l12', label: 'Recovery · 2 min · 0.14 km · 14:30/km (23:21/mi, 4.14 km/h, 2.57 mph) · HR 158/187', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l13', label: 'R2 · 2 min VO2 · 0.43 km · 4:38/km (7:27/mi, 12.95 km/h, 8.05 mph) · HR 176/187', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l14', label: 'Recovery · 2 min · 0.12 km · 16:57/km (27:16/mi, 3.54 km/h, 2.20 mph) · HR 157/187', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l15', label: 'R2 · 1 min VO2 · 0.23 km · 4:18/km (6:56/mi, 13.93 km/h, 8.66 mph) · HR 170/184', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l16', label: 'Recovery · 2 min · 0.15 km · 13:37/km (21:55/mi, 4.41 km/h, 2.74 mph) · HR 158/183', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l17', label: 'R3 · 3 min threshold · 0.62 km · 4:52/km (7:50/mi, 12.34 km/h, 7.67 mph) · HR 180/190', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l18', label: 'Recovery · 2 min · 0.17 km · 11:55/km (19:10/mi, 5.04 km/h, 3.13 mph) · HR 160/191', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l19', label: 'R3 · 2 min VO2 · 0.41 km · 4:53/km (7:51/mi, 12.30 km/h, 7.65 mph) · HR 176/188', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l20', label: 'Recovery · 2 min · 0.16 km · 12:27/km (20:02/mi, 4.82 km/h, 3.00 mph) · HR 160/189', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l21', label: 'R3 · 1 min VO2 · 0.23 km · 4:26/km (7:07/mi, 13.56 km/h, 8.42 mph) · HR 170/187', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l22', label: 'Recovery · 2 min · 0.17 km · 11:48/km (19:00/mi, 5.08 km/h, 3.16 mph) · HR 160/187', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l23', label: 'Cool-down · 1.00 km · 8:04 · 8:04/km (12:59/mi, 7.44 km/h, 4.62 mph) · HR 157/165', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l24', label: 'Cool-down · 0.03 km · 0:14 · 8:24/km (13:30/mi, 7.15 km/h, 4.44 mph) · HR 156/157', fields: ['time', 'avgHr', 'notes'] },
          { id: 'gt', label: 'Totals · 7.60 km / 4.72 mi · 54:50 · 7:13/km (11:36/mi, 5.17 mph) · HR 156/191 · Z1 1:03 · Z2 11:52 · Z3 16:06 · Z4 14:32 · Z5 11:05 · 773 kcal', fields: ['time', 'avgHr', 'notes'] },
        ],
      },
    ],
  };

  // Tue 12/22 · Week 11 · Garmin Indoor Cycling G 25479266226. No Marchon card received; not inventing a prescription.
  SESSIONS.w11_tue = {
    name: 'Indoor Cycling',
    duration: 'Garmin 12/22 · start 5:50 PM PT · indoor cycling · 24:05 · no distance recorded · HR 106/118 · below Z1 6:58 · Z1 17:10 · Z2–Z5 0 · 204 kcal · G 25479266226 · no Marchon card received',
    blocks: [
      {
        id: 'g', title: 'Garmin totals', meta: 'Indoor cycling · 24:05 · HR 106/118 · 204 kcal · G 25479266226',
        cues: 'Garmin Indoor Cycling G 25479266226, start 5:50:52 PM PT (01:50:52 UTC Dec 23). 24:05 (1445 s), 204 kcal (BMR 42). No distance recorded, so no pace or speed. HR avg 106 / max 118 / min 83 (chest strap, max HR 200). Zones from the HR stream on the chest-strap ranges (Z1 100-118, Z2 119-138, Z3 139-158, Z4 159-178, Z5 179+): below 100 6:58 - Z1 17:10 - Z2 0 - Z3 0 - Z4 0 - Z5 0. Garmin recorded one lap for the whole session. HR by 5-minute block (avg/max): 0-5 93/100; 5-10 103/117; 10-15 111/117; 15-20 113/118; 20-25 112/117. No Marchon card for Week 11 Tuesday is logged, so no prescription is invented. This was easy: avg HR 106 in Z1, max 118 at the top of Z1, nothing in Z2 or above, lighter than an easy-day target (RPE 4-5, low to mid 140s fine).',
        sets: [
          { id: 'l1', label: 'Lap 1 · whole session · 24:05 · no distance · HR 106/118', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b1', label: '0-5 min · HR avg 93 / max 100', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b2', label: '5-10 min · HR avg 103 / max 117', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b3', label: '10-15 min · HR avg 111 / max 117', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b4', label: '15-20 min · HR avg 113 / max 118', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b5', label: '20-25 min · HR avg 112 / max 117', fields: ['time', 'avgHr', 'notes'] },
          { id: 'gt', label: 'Totals · 24:05 · no distance · HR 106/118 · below Z1 6:58 · Z1 17:10 · Z2–Z5 0 · 204 kcal', fields: ['time', 'avgHr', 'notes'] },
        ],
      },
    ],
  };




  // Fri 1/01 · Week 12 · Garmin Indoor Cycling G 25579899291. Typical Friday rest day; no Marchon card received.
  SESSIONS.w12_fri = {
    name: 'Indoor Cycling',
    duration: 'Garmin 1/01 · start 10:21 AM PT · indoor cycling · 35:22 · no distance recorded · HR 104/121 · below Z1 9:56 · Z1 25:04 · Z2 0:22 · Z3–Z5 0 · 264 kcal · G 25579899291 · typical Friday rest day · no Marchon card received',
    blocks: [
      {
        id: 'g', title: 'Garmin totals', meta: 'Indoor cycling · 35:22 · HR 104/121 · 264 kcal · G 25579899291',
        cues: 'Garmin Indoor Cycling G 25579899291, start 10:21:04 AM PT (18:21:04 UTC). 35:22 (2122 s), 264 kcal (BMR 62). No distance recorded, so no pace or speed. HR avg 104 / max 121 / min 81 (chest strap, max HR 200). Zones from the HR stream on the chest-strap ranges (Z1 100-118, Z2 119-138, Z3 139-158, Z4 159-178, Z5 179+): below 100 9:56 - Z1 25:04 - Z2 0:22 - Z3 0 - Z4 0 - Z5 0. Garmin recorded one lap for the whole session. HR by 5-minute block (avg/max): 0-5 94/101; 5-10 96/105; 10-15 104/111; 15-20 106/114; 20-25 107/114; 25-30 110/120; 30-35 112/121; last seconds 113/116. No Marchon workout was attached, no Marchon card for Week 12 Friday is logged, and Friday is his usual rest day, so no prescription is invented. This was easy: avg HR 104 in Z1, max 121 just into Z2, nothing in Z3 or above, lighter than an easy-day target (RPE 4-5, low to mid 140s fine).',
        sets: [
          { id: 'l1', label: 'Lap 1 · whole session · 35:22 · no distance · HR 104/121', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b1', label: '0-5 min · HR avg 94 / max 101', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b2', label: '5-10 min · HR avg 96 / max 105', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b3', label: '10-15 min · HR avg 104 / max 111', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b4', label: '15-20 min · HR avg 106 / max 114', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b5', label: '20-25 min · HR avg 107 / max 114', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b6', label: '25-30 min · HR avg 110 / max 120', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b7', label: '30-35 min · HR avg 112 / max 121', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b8', label: '35:00-35:22 · HR avg 113 / max 116', fields: ['time', 'avgHr', 'notes'] },
          { id: 'gt', label: 'Totals · 35:22 · no distance · HR 104/121 · below Z1 9:56 · Z1 25:04 · Z2 0:22 · Z3–Z5 0 · 264 kcal', fields: ['time', 'avgHr', 'notes'] },
        ],
      },
    ],
  };

  // Thu 12/31 · Week 12 · Garmin Interval Conditioning G 25570978049. Watch workout is Hybrid Interval Conditioning.
  SESSIONS.w12_thu = {
    name: 'Interval Conditioning',
    duration: 'Garmin 12/31 · start 11:21 AM PT · outdoor San Francisco · 6.88 km / 4.27 mi · 52:32 timer (elapsed 52:41, moving 52:10) · 7:38/km (12:18/mi, 7.85 km/h, 4.88 mph) · HR 142/177 · below Z1 0:19 · Z1 4:29 · Z2 20:15 · Z3 15:23 · Z4 12:07 · Z5 0 · 656 kcal · G 25570978049 · 12 × 45 s VO2',
    blocks: [
      {
        id: 'plan', title: 'Watch workout · Hybrid Interval Conditioning', meta: 'Pogo 1-2 reps · 15 min easy warm-up · 6 × (45 s VO2 + 1:15 easy) · 3 min easy · 6 × (45 s VO2 + 1:15 easy) · 10 min easy cool-down',
        cues: 'From the Garmin workout attached to this activity (Hybrid: Interval Conditioning - Interval Conditioning, workout 1808240043). Running option: Pogo Jump Series 1-2 reps. Warm up 15 min easy. Intervals set 1 repeat 6x: 45 s VO2 max, 1:15 easy. Midpoint recovery 3 min easy. Intervals set 2 repeat 6x: 45 s VO2 max, 1:15 easy. Cool down 10 min easy. Bike option was not used. No separate Marchon screenshot for Week 12 Thursday.',
        sets: [
          { id: 'p1', label: 'Prescription · Pogo Jump Series 1-2 reps, then 15 min easy warm-up', fields: ['notes'] },
          { id: 'p2', label: 'Prescription · 6 × (45 s VO2 max + 1:15 easy), 3 min easy midpoint, 6 × (45 s VO2 max + 1:15 easy)', fields: ['notes'] },
          { id: 'p3', label: 'Prescription · 10 min easy cool-down', fields: ['notes'] },
        ],
      },
      {
        id: 'g', title: 'Garmin totals', meta: 'Outdoor run · 6.88 km / 4.27 mi · 52:32 · HR 142/177 · 656 kcal · G 25570978049',
        cues: 'Garmin running G 25570978049, "San Francisco - Hybrid: Interval Conditioning -", start 11:21:10 AM PT (19:21:10 UTC). 6.88 km (4.27 mi) in 52:32 timer (3152 s; elapsed 52:41; moving 52:10), 656 kcal (BMR 82). Timer pace 7:38/km (12:18/mi, 7.85 km/h, 4.88 mph); moving pace 7:35/km (12:12/mi, 7.91 km/h, 4.91 mph). HR avg 142 / max 177 / min 83 (chest strap, max HR 200). Zones (Garmin; Z1 100-118, Z2 119-138, Z3 139-158, Z4 159-178, Z5 179+): below 100 0:19 - Z1 4:29 - Z2 20:15 - Z3 15:23 - Z4 12:07 - Z5 0. GPS track saved in San Francisco. All 12 × 45 s VO2 reps completed. Work reps together 2.02 km in 9:00, 4:27/km (7:09/mi, 13.50 km/h, 8.39 mph). Set 1 work 1.01 km, 4:28/km (7:11/mi, 8.36 mph), avg HR 148-154. Set 2 work 1.02 km, 4:26/km (7:08/mi, 8.42 mph), avg HR 148-158. Warm-up 15:00, 1.90 km, 7:53/km (12:42/mi, 7.61 km/h, 4.73 mph), HR 124-131. Cool-down 10:17, 1.41 km, 7:17/km (11:44/mi, 8.23 km/h, 5.11 mph), HR 149-156. Intervals are the hard day. Work-rep average HR stayed 148-158 (Z3), with peaks in Z4 (164-177) and no time in Z5. Rep pace averaged faster than the 4:49/km 10-minute test pace. Cool-down HR stayed around 151-156 (Z3), not fully easy.',
        sets: [
          { id: 'l1', label: 'Pogo · 20.8 m · 0:14 · 10:51/km (17:28/mi, 5.53 km/h, 3.44 mph) · HR 95/108', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l2', label: 'Pogo · 2 m · 0:02 · 13:22/km (21:31/mi, 4.49 km/h, 2.79 mph) · HR 110/110', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l3', label: 'Warm-up · 1.00 km · 7:52 timer (elapsed 8:00, about 8 s paused) · 7:52/km (12:39/mi, 7.63 km/h, 4.74 mph) · HR 124/133', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l4', label: 'Warm-up · 901.6 m · 7:08 · 7:55/km (12:44/mi, 7.58 km/h, 4.71 mph) · HR 131/137', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l5', label: 'Set 1 rep 1 · 45 s VO2 · 154.3 m · 0:45 · 4:52/km (7:49/mi, 12.34 km/h, 7.67 mph) · HR 153/164', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l6', label: 'Set 1 recovery 1 · 1:15 easy · 104.9 m · 1:15 · 11:55/km (19:10/mi, 5.04 km/h, 3.13 mph) · HR 138/164', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l7', label: 'Set 1 rep 2 · 45 s VO2 · 180.7 m · 0:45 · 4:09/km (6:41/mi, 14.45 km/h, 8.98 mph) · HR 149/165', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l8', label: 'Set 1 recovery 2 · 1:15 easy · 111.3 m · 1:15 · 11:14/km (18:05/mi, 5.34 km/h, 3.32 mph) · HR 141/164', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l9', label: 'Set 1 rep 3 · 45 s VO2 · 171.5 m · 0:45 · 4:22/km (7:02/mi, 13.72 km/h, 8.52 mph) · HR 151/170', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l10', label: 'Set 1 recovery 3 · 1:15 easy · 108.8 m · 1:15 · 11:29/km (18:29/mi, 5.22 km/h, 3.25 mph) · HR 147/171', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l11', label: 'Set 1 rep 4 · 45 s VO2 · 167.2 m · 0:45 · 4:29/km (7:13/mi, 13.38 km/h, 8.31 mph) · HR 148/171', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l12', label: 'Set 1 recovery 4 · 1:15 easy · 93.8 m · 1:15 (moving 0:59) · 13:19/km (21:26/mi, 4.50 km/h, 2.80 mph) · HR 150/172', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l13', label: 'Set 1 rep 5 · 45 s VO2 · 162.1 m · 0:45 · 4:38/km (7:27/mi, 12.97 km/h, 8.06 mph) · HR 154/174', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l14', label: 'Set 1 recovery 5 · 1:15 easy · 98 m · 1:15 · 12:45/km (20:32/mi, 4.70 km/h, 2.92 mph) · HR 151/176', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l15', label: 'Set 1 rep 6 · 45 s VO2 · 172.8 m · 0:45 · 4:20/km (6:59/mi, 13.82 km/h, 8.59 mph) · HR 152/173', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l16', label: 'Set 1 recovery 6 · 1:15 easy · 96.8 m · 1:15 · 12:54/km (20:46/mi, 4.65 km/h, 2.89 mph) · HR 153/175', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l17', label: 'Midpoint recovery · 3 min easy · 226.5 m · 3:00 · 13:15/km (21:19/mi, 4.53 km/h, 2.81 mph) · HR 116/126', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l18', label: 'Set 2 rep 1 · 45 s VO2 · 164.2 m · 0:45 · 4:34/km (7:21/mi, 13.14 km/h, 8.16 mph) · HR 148/165', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l19', label: 'Set 2 recovery 1 · 1:15 easy · 109.6 m · 1:15 · 11:24/km (18:21/mi, 5.26 km/h, 3.27 mph) · HR 145/169', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l20', label: 'Set 2 rep 2 · 45 s VO2 · 170.6 m · 0:45 · 4:24/km (7:05/mi, 13.65 km/h, 8.48 mph) · HR 152/170', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l21', label: 'Set 2 recovery 2 · 1:15 easy · 114.3 m · 1:15 · 10:56/km (17:36/mi, 5.48 km/h, 3.41 mph) · HR 153/172', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l22', label: 'Set 2 rep 3 · 45 s VO2 · 170.7 m · 0:45 · 4:24/km (7:04/mi, 13.66 km/h, 8.49 mph) · HR 156/173', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l23', label: 'Set 2 recovery 3 · 1:15 easy · 117.1 m · 1:15 · 10:40/km (17:11/mi, 5.62 km/h, 3.49 mph) · HR 152/175', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l24', label: 'Set 2 rep 4 · 45 s VO2 · 171 m · 0:45 · 4:23/km (7:03/mi, 13.68 km/h, 8.50 mph) · HR 158/174', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l25', label: 'Set 2 recovery 4 · 1:15 easy · 112 m · 1:15 · 11:10/km (17:58/mi, 5.37 km/h, 3.34 mph) · HR 153/175', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l26', label: 'Set 2 rep 5 · 45 s VO2 · 171 m · 0:45 · 4:23/km (7:04/mi, 13.68 km/h, 8.50 mph) · HR 157/173', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l27', label: 'Set 2 recovery 5 · 1:15 easy · 113.9 m · 1:15 · 10:59/km (17:40/mi, 5.47 km/h, 3.40 mph) · HR 153/177', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l28', label: 'Set 2 rep 6 · 45 s VO2 · 168.5 m · 0:45 · 4:27/km (7:10/mi, 13.48 km/h, 8.38 mph) · HR 157/175', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l29', label: 'Set 2 recovery 6 · 1:15 easy · 111 m · 1:15 · 11:16/km (18:07/mi, 5.33 km/h, 3.31 mph) · HR 157/177', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l30', label: 'Cool-down · 1.00 km · 7:17 · 7:17/km (11:43/mi, 8.24 km/h, 5.12 mph) · HR 156/162', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l31', label: 'Cool-down · 379.7 m · 2:43 · 7:10/km (11:31/mi, 8.38 km/h, 5.21 mph) · HR 151/161', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l32', label: 'Cool-down end · 31.3 m · 0:17 · 9:10/km (14:45/mi, 6.55 km/h, 4.07 mph) · HR 149/151', fields: ['time', 'avgHr', 'notes'] },
          { id: 'gt', label: 'Totals · 6.88 km / 4.27 mi · 52:32 · 7:38/km (12:18/mi, 4.88 mph) · HR 142/177 · below Z1 0:19 · Z1 4:29 · Z2 20:15 · Z3 15:23 · Z4 12:07 · Z5 0 · 656 kcal', fields: ['time', 'avgHr', 'notes'] },
        ],
      },
    ],
  };

  // Wed 12/30 · Week 12 · Garmin Full Body 2 (Bench Focused) G 25558098680. Matched to the watch workout.
  SESSIONS.w12_wed = {
    name: 'Full Body 2 (Bench Focused)',
    duration: 'Garmin 12/30 · start 7:53 AM PT · Full Body 2 (Bench Focused) · 1:13:13 timer (elapsed 1:14:35, moving 1:02:40) · 23 active sets / 139 reps · HR 105/151 · below Z1 29:00 · Z1 35:00 · Z2 4:18 · Z3 6:17 · Z4 0 · Z5 0 · 515 kcal · G 25558098680 · weights not recorded',
    blocks: [
      {
        id: 'rx', title: 'Watch workout · Full Body 2 (Bench Focused)', meta: 'Warm-up 6 min AMRAP · A bench 4×3 · B Hatfield split squat 3×8-10 · C ham curl + lateral raise 3 sets · D preacher curl + skull crusher 3 sets · E calf raise + crunches 3 sets',
        cues: 'From the Garmin workout attached to this activity, Hybrid: Full Body 2 (Bench Focused). Warm up: 6 min AMRAP of 8/6 cal Ski Erg, 8 alternating DB bench press, 10 wide-grip pulldown. Step A: barbell bench press, straight sets, 4×3, 2 min rest. Step B: barbell Hatfield split squat, 3×8-10, 2 min rest. Step C superset: machine lying prone hamstring curl 10-15 and DB standing lateral raise 12-15, 3 sets, 2 min rest. Step D superset: EZ-bar preacher curl 10-15 and DB skull crusher 10-15, 3 sets, 1 min rest. Step E superset: single-leg calf raise 12-15 and crunches 12-20, 3 sets, 1 min rest. No separate Marchon screenshot for Week 12 Wednesday. Weights were not recorded.',
        sets: [],
      },
      {
        id: 'g', title: 'Garmin totals', meta: 'Strength · 1:13:13 · 23 active sets / 139 reps · HR 105/151 · 515 kcal · G 25558098680',
        cues: 'Garmin G 25558098680, Hybrid: Full Body 2 (Bench Focus), start 7:53:54 AM PT (15:53:54 UTC Dec 30). 1:13:13 timer (4393 s, elapsed 1:14:35, moving 1:02:40), 515 kcal (BMR 117), HR avg 105 / max 151 / min 77 (chest strap, max HR 200). Zones from the HR stream over the elapsed recording, chest-strap ranges (Z1 100-118, Z2 119-138, Z3 139-158, Z4 159-178, Z5 179+): below 100 29:00 - Z1 35:00 - Z2 4:18 - Z3 6:17 - Z4 0 - Z5 0. Garmin counted 23 active sets and 139 reps; weights were not recorded. One Garmin lap for the whole session. No distance, so no pace. Strength session: low HR is normal. HR rose late, avg 126 then 144 in the last two 5-minute blocks, max 151.',
        sets: [
          { id: 's1', label: 'Warm-up · 6 min AMRAP · 22 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's2', label: 'Bench press 1/4 · prescribed 3 · recorded 5 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's3', label: 'Bench press 2/4 · prescribed 3 · recorded 4 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's4', label: 'Bench press 3/4 · prescribed 3 · recorded 3 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's5', label: 'Bench press 4/4 · prescribed 3 · recorded 4 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's6', label: 'Hatfield split squat 1/3 · prescribed 8-10 · recorded 11 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's7', label: 'Hatfield split squat 2/3 · prescribed 8-10 · recorded 21 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's8', label: 'Hatfield split squat 3/3 · prescribed 8-10 · recorded 4 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's9', label: 'Lying prone hamstring curl 1/3 · prescribed 10-15 · recorded 13 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's10', label: 'Standing lateral raise 1/3 · prescribed 12-15 · recorded 5 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's11', label: 'Lying prone hamstring curl 2/3 · prescribed 10-15 · recorded 12 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's12', label: 'Standing lateral raise 2/3 · prescribed 12-15 · recorded 0 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's13', label: 'Lying prone hamstring curl 3/3 · prescribed 10-15 · recorded 0 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's14', label: 'Standing lateral raise 3/3 · prescribed 12-15 · recorded 12 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's15', label: 'EZ-bar preacher curl 1/3 · prescribed 10-15 · recorded 4 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's16', label: 'DB skull crusher 1/3 · prescribed 10-15 · recorded 11 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's17', label: 'EZ-bar preacher curl 2/3 · recorded 0 reps · 0.8 s', fields: ['reps', 'weight', 'notes'] },
          { id: 's18', label: 'DB skull crusher 2/3 · recorded 0 reps · 0.8 s', fields: ['reps', 'weight', 'notes'] },
          { id: 's19', label: 'EZ-bar preacher curl 3/3 · recorded 0 reps · 1.2 s', fields: ['reps', 'weight', 'notes'] },
          { id: 's20', label: 'DB skull crusher 3/3 · recorded 0 reps · 1.6 s', fields: ['reps', 'weight', 'notes'] },
          { id: 's21', label: 'Single-leg calf raise · recorded 0 reps · 1.3 s', fields: ['reps', 'weight', 'notes'] },
          { id: 's22', label: 'Crunches · recorded 0 reps · 1.1 s', fields: ['reps', 'weight', 'notes'] },
          { id: 's23', label: 'Single-leg calf raise · recorded 8 reps · 9:24', fields: ['reps', 'weight', 'notes'] },
          { id: 'gt', label: 'Totals · 1:13:13 · 23 active sets / 139 reps · HR 105/151 · below Z1 29:00 · Z1 35:00 · Z2 4:18 · Z3 6:17 · 515 kcal', fields: ['time', 'avgHr', 'notes'] },
        ],
      },
    ],
  };

  // Mon 12/28 · Week 12 · Garmin Strength Training G 25539209635. No Marchon card received; not inventing a prescription.
  SESSIONS.w12_mon = {
    name: 'Strength Training',
    duration: 'Garmin 12/28 · start 5:32 PM PT · Strength Training · 1:26:32 elapsed (moving 35:26) · 17 sets / 239 reps · HR 102/146 · below Z1 41:36 · Z1 29:36 · Z2 14:18 · Z3 1:03 · Z4 0 · Z5 0 · 535 kcal · G 25539209635 · exercises/weights not identified · no Marchon card received',
    blocks: [
      {
        id: 'g', title: 'Garmin totals', meta: 'Strength · 1:26:32 · 17 sets / 239 reps · HR 102/146 · 535 kcal · G 25539209635',
        cues: 'Garmin Strength Training G 25539209635, start 5:32:17 PM PT (01:32:17 UTC Dec 29). 1:26:32 elapsed (5192 s, moving 35:26), 535 kcal (BMR 137), HR avg 102 / max 146 / min 71 (chest strap, max HR 200). Zones from the HR stream on the chest-strap ranges (Z1 100-118, Z2 119-138, Z3 139-158, Z4 159-178, Z5 179+): below 100 41:36 - Z1 29:36 - Z2 14:18 - Z3 1:03 - Z4 0 - Z5 0. 17 sets, 239 reps. Per-set reps: 10, 15, 15, 13, 19, 18, 11, 10, 11, 19, 28, 11, 13, 10, 11, 13, 12. Garmin exercise labels are guesses and weights were not recorded. One Garmin lap for the whole session. No distance, so no pace. No Marchon card for Week 12 Monday is logged, so no prescription is invented. Low HR is normal for strength.',
        sets: [
          { id: 's1', label: 'Set 1 · 10 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's2', label: 'Set 2 · 15 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's3', label: 'Set 3 · 15 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's4', label: 'Set 4 · 13 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's5', label: 'Set 5 · 19 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's6', label: 'Set 6 · 18 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's7', label: 'Set 7 · 11 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's8', label: 'Set 8 · 10 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's9', label: 'Set 9 · 11 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's10', label: 'Set 10 · 19 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's11', label: 'Set 11 · 28 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's12', label: 'Set 12 · 11 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's13', label: 'Set 13 · 13 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's14', label: 'Set 14 · 10 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's15', label: 'Set 15 · 11 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's16', label: 'Set 16 · 13 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's17', label: 'Set 17 · 12 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 'gt', label: 'Totals · 1:26:32 · 17 sets / 239 reps · HR 102/146 · below Z1 41:36 · Z1 29:36 · Z2 14:18 · Z3 1:03 · 535 kcal', fields: ['time', 'avgHr', 'notes'] },
        ],
      },
    ],
  };

  // Mon 12/21 · Week 11 · Garmin Strength Training G 25468983902. No Marchon card received; not inventing a prescription.
  SESSIONS.w11_mon = {
    name: 'Strength Training',
    duration: 'Garmin 12/21 · start 6:46 PM PT · Strength Training · 1:19:08 elapsed (moving 35:56) · 19 sets / 206 reps · HR 102/139 · below Z1 34:41 · Z1 33:00 · Z2 11:22 · Z3 0:06 · Z4 0 · Z5 0 · 494 kcal · G 25468983902 · exercises/weights not identified · no Marchon card received',
    blocks: [
      {
        id: 'g', title: 'Garmin totals', meta: 'Strength · 1:19:08 · 19 sets / 206 reps · HR 102/139 · 494 kcal · G 25468983902',
        cues: 'Garmin Strength Training G 25468983902, start 6:46:00 PM PT (02:46:00 UTC Dec 22). 1:19:08 elapsed (4748 s, moving 35:56), 494 kcal (BMR 120), HR avg 102 / max 139 / min 60 (chest strap, max HR 200). Zones from the HR stream on the chest-strap ranges (Z1 100-118, Z2 119-138, Z3 139-158, Z4 159-178, Z5 179+): below 100 34:41 - Z1 33:00 - Z2 11:22 - Z3 0:06 - Z4 0 - Z5 0. 19 sets, 206 reps. Per-set reps: 25, 6, 4, 6, 5, 7, 6, 9, 15, 20, 0, 11, 11, 0, 26, 21, 11, 10, 13. Garmin did not identify exercises or weights reliably. No Marchon card for Week 11 Monday is logged, so no prescription is invented. Low HR is normal for strength.',
        sets: [
          { id: 's1', label: 'Set 1 · 25 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's2', label: 'Set 2 · 6 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's3', label: 'Set 3 · 4 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's4', label: 'Set 4 · 6 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's5', label: 'Set 5 · 5 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's6', label: 'Set 6 · 7 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's7', label: 'Set 7 · 6 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's8', label: 'Set 8 · 9 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's9', label: 'Set 9 · 15 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's10', label: 'Set 10 · 20 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's11', label: 'Set 11 · 0 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's12', label: 'Set 12 · 11 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's13', label: 'Set 13 · 11 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's14', label: 'Set 14 · 0 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's15', label: 'Set 15 · 26 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's16', label: 'Set 16 · 21 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's17', label: 'Set 17 · 11 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's18', label: 'Set 18 · 10 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 's19', label: 'Set 19 · 13 reps', fields: ['reps', 'weight', 'notes'] },
          { id: 'gt', label: 'Totals · 1:19:08 · 19 sets / 206 reps · HR 102/139 · below Z1 34:41 · Z1 33:00 · Z2 11:22 · Z3 0:06 · 494 kcal', fields: ['time', 'avgHr', 'notes'] },
        ],
      },
    ],
  };

  // Sun 12/20 · Week 10 · Garmin treadmill run G 25458342444. No Marchon card received; not inventing a prescription.
  SESSIONS.w10_sun = {
    name: 'Treadmill run',
    duration: 'Garmin 12/20 · start 3:47 PM PT · treadmill · 3.59 km / 2.23 mi · 30:12 elapsed (moving 29:54) · 8:25/km (13:33/mi, 7.12 km/h, 4.43 mph) · HR 128/140 · below Z1 0:08 · Z1 1:37 · Z2 28:14 · Z3 0:13 · Z4 0 · Z5 0 · 344 kcal · G 25458342444 · no Marchon card received',
    blocks: [
      {
        id: 'g', title: 'Garmin totals', meta: 'Treadmill · 3.59 km / 2.23 mi · 30:12 · HR 128/140 · 344 kcal · G 25458342444',
        cues: 'Garmin Treadmill Running G 25458342444, start 3:47:03 PM PT (23:47:03 UTC). 3.59 km (2.23 mi) in 30:12 elapsed (1812 s; moving 29:54), 344 kcal (BMR 51). Elapsed pace 8:25/km (13:33/mi, 7.12 km/h, 4.43 mph); moving pace 8:20/km (13:25/mi, 7.20 km/h, 4.47 mph). HR avg 128 / max 140 / min 94 (chest strap, max HR 200). Zones (Garmin; Z1 100-118, Z2 119-138, Z3 139-158, Z4 159-178, Z5 179+): below 100 0:08 - Z1 1:37 - Z2 28:14 - Z3 0:13 - Z4 0 - Z5 0. Laps: 1.00 km 8:39 (8:39/km, 13:55/mi, 6.94 km/h, 4.31 mph) HR 121/129; 1.00 km 8:18 (8:18/km, 13:22/mi, 7.23 km/h, 4.49 mph) HR 127/132; 1.00 km 8:19 (8:19/km, 13:23/mi, 7.22 km/h, 4.48 mph) HR 131/136; 0.59 km 4:56 (8:26/km, 13:34/mi, 7.12 km/h, 4.42 mph) HR 135/140. HR by 5-minute block (avg/max): 0-5 118/126; 5-10 125/130; 10-15 127/132; 15-20 130/136; 20-25 132/136; 25-30 135/140; last seconds 133/135. No Marchon card for Week 10 Sunday is logged, so no prescription is invented. This was easy: avg HR 128 in Z2, max 140 just into Z3 for 0:13, nothing in Z4 or above, within an easy-day range (RPE 4-5, low to mid 140s fine).',
        sets: [
          { id: 'l1', label: 'Lap 1 · 1.00 km · 8:39 · 8:39/km (13:55/mi, 6.94 km/h, 4.31 mph) · HR 121/129', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l2', label: 'Lap 2 · 1.00 km · 8:18 · 8:18/km (13:22/mi, 7.23 km/h, 4.49 mph) · HR 127/132', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l3', label: 'Lap 3 · 1.00 km · 8:19 · 8:19/km (13:23/mi, 7.22 km/h, 4.48 mph) · HR 131/136', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l4', label: 'Lap 4 · 0.59 km · 4:56 · 8:26/km (13:34/mi, 7.12 km/h, 4.42 mph) · HR 135/140', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b1', label: '0-5 min · HR avg 118 / max 126', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b2', label: '5-10 min · HR avg 125 / max 130', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b3', label: '10-15 min · HR avg 127 / max 132', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b4', label: '15-20 min · HR avg 130 / max 136', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b5', label: '20-25 min · HR avg 132 / max 136', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b6', label: '25-30 min · HR avg 135 / max 140', fields: ['time', 'avgHr', 'notes'] },
          { id: 'gt', label: 'Totals · 3.59 km / 2.23 mi · 30:12 · 8:25/km (13:33/mi, 4.43 mph) · HR 128/140 · below Z1 0:08 · Z1 1:37 · Z2 28:14 · Z3 0:13 · Z4–Z5 0 · 344 kcal', fields: ['time', 'avgHr', 'notes'] },
        ],
      },
    ],
  };

  // Sat 12/19 · Week 10 · Garmin Indoor Cycling G 25446250911. No Marchon card received; not inventing a prescription.
  SESSIONS.w10_sat = {
    name: 'Indoor Cycling',
    duration: 'Garmin 12/19 · start 9:20 AM PT · indoor cycling · 30:16 · no distance recorded · HR 122/135 · below Z1 0:53 · Z1 7:13 · Z2 22:10 · Z3–Z5 0 · 344 kcal · G 25446250911 · no Marchon card received',
    blocks: [
      {
        id: 'g', title: 'Garmin totals', meta: 'Indoor cycling · 30:16 · HR 122/135 · 344 kcal · G 25446250911',
        cues: 'Garmin Indoor Cycling G 25446250911, start 9:20:25 AM PT (17:20:25 UTC). 30:16 (1816 s), 344 kcal (BMR 53). No distance recorded, so no pace or speed. HR avg 122 / max 135 / min 81 (chest strap, max HR 200). Zones from the HR stream on the chest-strap ranges (Z1 100-118, Z2 119-138, Z3 139-158, Z4 159-178, Z5 179+): below 100 0:53 - Z1 7:13 - Z2 22:10 - Z3 0 - Z4 0 - Z5 0. Garmin recorded one lap for the whole session. HR by 5-minute block (avg/max): 0-5 109/117; 5-10 118/125; 10-15 123/130; 15-20 126/132; 20-25 128/135; 25-30 127/135; last seconds 114/121. No Marchon card for Week 10 Saturday is logged, so no prescription is invented. This was easy: avg HR 122 in Z2, max 135 in Z2, nothing in Z3 or above, lighter than an easy-day target (RPE 4-5, low to mid 140s fine).',
        sets: [
          { id: 'l1', label: 'Lap 1 · whole session · 30:16 · no distance · HR 122/135', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b1', label: '0-5 min · HR avg 109 / max 117', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b2', label: '5-10 min · HR avg 118 / max 125', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b3', label: '10-15 min · HR avg 123 / max 130', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b4', label: '15-20 min · HR avg 126 / max 132', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b5', label: '20-25 min · HR avg 128 / max 135', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b6', label: '25-30 min · HR avg 127 / max 135', fields: ['time', 'avgHr', 'notes'] },
          { id: 'gt', label: 'Totals · 30:16 · no distance · HR 122/135 · below Z1 0:53 · Z1 7:13 · Z2 22:10 · Z3–Z5 0 · 344 kcal', fields: ['time', 'avgHr', 'notes'] },
        ],
      },
    ],
  };

  // Fri 12/18 · Week 10 · Garmin Indoor Cycling G 25434644260. Typical Friday rest day; no Marchon card received; not inventing a prescription.
  SESSIONS.w10_fri = {
    name: 'Indoor Cycling',
    duration: 'Garmin 12/18 · start 6:23 AM PT · indoor cycling · 30:06 · no distance recorded · HR 118/133 · below Z1 1:02 · Z1 14:50 · Z2 14:13 · Z3–Z5 0 · 316 kcal · G 25434644260 · typical Friday rest day · no Marchon card received',
    blocks: [
      {
        id: 'g', title: 'Garmin totals', meta: 'Indoor cycling · 30:06 · HR 118/133 · 316 kcal · G 25434644260',
        cues: 'Garmin Indoor Cycling G 25434644260, start 6:23:16 AM PT (14:23:16 UTC). 30:06 (1806 s), 316 kcal (BMR 53). No distance recorded, so no pace or speed. HR avg 118 / max 133 / min 93 (chest strap, max HR 200). Zones from the HR stream on the chest-strap ranges (Z1 100-118, Z2 119-138, Z3 139-158, Z4 159-178, Z5 179+): below 100 1:02 - Z1 14:50 - Z2 14:13 - Z3 0 - Z4 0 - Z5 0. Garmin recorded one lap for the whole session. HR by 5-minute block (avg/max): 0-5 107/118; 5-10 116/121; 10-15 117/122; 15-20 119/127; 20-25 124/133; 25-30 125/131; last seconds 118/120. No Marchon card for Week 10 Friday is logged, and Friday is his usual rest day, so no prescription is invented. This was easy: avg HR 118 at the top of Z1, max 133 in Z2, nothing in Z3 or above, lighter than an easy-day target (RPE 4-5, low to mid 140s fine).',
        sets: [
          { id: 'l1', label: 'Lap 1 · whole session · 30:06 · no distance · HR 118/133', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b1', label: '0-5 min · HR avg 107 / max 118', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b2', label: '5-10 min · HR avg 116 / max 121', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b3', label: '10-15 min · HR avg 117 / max 122', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b4', label: '15-20 min · HR avg 119 / max 127', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b5', label: '20-25 min · HR avg 124 / max 133', fields: ['time', 'avgHr', 'notes'] },
          { id: 'b6', label: '25-30 min · HR avg 125 / max 131', fields: ['time', 'avgHr', 'notes'] },
          { id: 'gt', label: 'Totals · 30:06 · no distance · HR 118/133 · below Z1 1:02 · Z1 14:50 · Z2 14:13 · Z3–Z5 0 · 316 kcal', fields: ['time', 'avgHr', 'notes'] },
        ],
      },
    ],
  };

  // Thu 12/17 · Week 10 · Garmin treadmill run G 25430234676. No Marchon card received; not inventing a prescription.
  SESSIONS.w10_thu = {
    name: 'Treadmill run',
    duration: 'Garmin 12/17 · start 6:56 PM PT · treadmill · 4.61 km / 2.87 mi · 41:02 (moving 37:05) · 8:54/km (14:19/mi, 6.74 km/h, 4.19 mph) · HR 137/179 · Z1 2:40 · Z2 19:25 · Z3 14:22 · Z4 3:48 · Z5 0:08 · 511 kcal · G 25430234676 · no Marchon card received',
    blocks: [
      {
        id: 'g', title: 'Garmin totals', meta: 'Treadmill · 4.61 km / 2.87 mi · 41:02 · HR 137/179 · 511 kcal · G 25430234676',
        cues: 'Garmin Treadmill Running G 25430234676, start 6:56:17 PM PT (02:56:17 UTC Dec 18). 4.61 km (2.87 mi) in 41:02 timer (2462 s; elapsed 41:16; moving 37:05), 511 kcal. Timer pace 8:54/km (14:19/mi, 6.74 km/h, 4.19 mph); moving pace 8:02/km (12:57/mi, 7.46 km/h, 4.64 mph). HR avg 137 / max 179 / min 82 (chest strap, max HR 200). Zones (Garmin; Z1 100-118, Z2 119-138, Z3 139-158, Z4 159-178, Z5 179+): Z1 2:40 - Z2 19:25 - Z3 14:22 - Z4 3:48 - Z5 0:08. Structure: easy opening laps 1-3, 2.38 km in 20:07, HR 120 / 129 / 133; lap 4 stopped 1:33; four harder efforts about 1:00-1:17 (laps 5, 7, 9, 11) with avg HR 147, 153, 159, 163 and max 168, 172, 176, 178, separated by recoveries of about 1:31 (laps 6, 8, 10); cooldown laps 12-13, 1.13 km in 10:30, HR 147 then 143. Treadmill belt speeds were not reported, so rep paces below are Garmin lap estimates and include rest inside the lap. No Marchon card for Week 10 Thursday is logged, so no prescription is invented. Opening was easy (HR 120-133). The four later efforts were hard (Z4, max 178), which fits an interval day and would be harder than an easy or tempo target.',
        sets: [
          { id: 'l1', label: 'Lap 1 · 1.00 km · 8:45 · 8:45/km · 14:05/mi · 4.26 mph · HR 120/129 · easy opening', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l2', label: 'Lap 2 · 1.00 km · 8:13 · 8:13/km · 13:14/mi · 4.54 mph · HR 129/133 · easy opening', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l3', label: 'Lap 3 · 0.38 km · 3:08 · 8:17/km · 13:19/mi · 4.51 mph · HR 133/137 · easy opening', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l4', label: 'Lap 4 · 0.01 km · 1:33 · stopped · HR 117/138', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l5', label: 'Lap 5 · effort 1 · 0.21 km · 1:17 (moving 1:07) · lap 6:09/km · 9:53/mi · 6.07 mph · moving 5:22/km · 8:38/mi · 6.94 mph · HR 147/168', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l6', label: 'Lap 6 · recovery · 0.16 km · 1:33 · 10:00/km · 16:05/mi · 3.73 mph · HR 145/162', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l7', label: 'Lap 7 · effort 2 · 0.16 km · 1:00 (moving 0:52) · lap 6:15/km · 10:04/mi · 5.96 mph · moving 5:24/km · 8:41/mi · 6.91 mph · HR 153/172', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l8', label: 'Lap 8 · recovery · 0.14 km · 1:31 · 10:59/km · 17:40/mi · 3.40 mph · HR 155/171', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l9', label: 'Lap 9 · effort 3 · 0.14 km · 1:00 (moving 0:51) · lap 6:56/km · 11:09/mi · 5.38 mph · moving 5:54/km · 9:30/mi · 6.31 mph · HR 159/176', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l10', label: 'Lap 10 · recovery · 0.14 km · 1:31 · 11:09/km · 17:57/mi · 3.34 mph · HR 159/176', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l11', label: 'Lap 11 · effort 4 · 0.15 km · 1:00 (moving 0:52) · lap 6:33/km · 10:33/mi · 5.69 mph · moving 5:40/km · 9:08/mi · 6.57 mph · HR 163/178', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l12', label: 'Lap 12 · 1.00 km · 9:21 · 9:21/km · 15:02/mi · 3.99 mph · HR 147/179 · cooldown', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l13', label: 'Lap 13 · 0.13 km · 1:10 · 8:59/km · 14:27/mi · 4.15 mph · HR 143/147 · cooldown', fields: ['time', 'avgHr', 'notes'] },
          { id: 'gt', label: 'Totals · 4.61 km / 2.87 mi · 41:02 · 8:54/km · 14:19/mi · 4.19 mph · HR 137/179 · Z1 2:40 · Z2 19:25 · Z3 14:22 · Z4 3:48 · Z5 0:08 · 511 kcal', fields: ['time', 'avgHr', 'notes'] },
        ],
      },
    ],
  };

  // Wed 12/16 · Week 10 · Garmin Strength Training G 25420453217. No Marchon card received; not inventing a prescription.
  SESSIONS.w10_wed = {
    name: 'Strength Training',
    duration: 'Garmin 12/16 · start 6:49 PM PT · Strength Training · 1:11:15 elapsed (moving 33:25) · 16 sets / 132 reps · HR 97/142 · Z1 26:26 · Z2 5:52 · Z3 0:17 · Z4 0 · Z5 0 · 419 kcal · G 25420453217 · exercises/weights not identified · no Marchon card received',
    blocks: [
      {
        id: 'g', title: 'Garmin totals', meta: 'Strength Training · 1:11:15 · moving 33:25 · 16 sets / 132 reps · HR 97/142 · 419 kcal · G 25420453217',
        cues: 'Garmin Strength Training G 25420453217, start 6:49:22 PM PT (02:49:22 UTC Dec 17). 1:11:15 elapsed (4275 s), moving 33:25, 419 kcal, HR avg 97 / max 142 / min 65 (chest strap, max HR 200). Zones (from HR stream): Z1 26:26 - Z2 5:52 - Z3 0:17 - Z4 0 - Z5 0 (below Z1 38:40). 16 sets, 132 reps; Garmin did not identify most exercises or weights (set guesses are low-confidence). No Marchon card for Week 10 Wednesday is logged, so no prescription is invented and nothing is compared to intent. Low HR is normal for strength.',
        sets: [
          { id: 's1', label: 'Set 1 · 34 reps · 375 s · Garmin guess: barbell deadlift (60%) · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's2', label: 'Set 2 · 7 reps · 31 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's3', label: 'Set 3 · 7 reps · 30 s · Garmin guess: push-up (55%) · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's4', label: 'Set 4 · 7 reps · 117 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's5', label: 'Set 5 · 8 reps · 80 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's6', label: 'Set 6 · 11 reps · 277 s · Garmin guess: push-up · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's7', label: 'Set 7 · 14 reps · 255 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's8', label: 'Set 8 · 4 reps · 165 s · Garmin guess: bench press (84%) · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's9', label: 'Set 9 · 5 reps · 147 s · Garmin guess: bench press (64%) · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's10', label: 'Set 10 · 4 reps · 59 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's11', label: 'Set 11 · 3 reps · 131 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's12', label: 'Set 12 · 0 reps · 46 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's13', label: 'Set 13 · 10 reps · 120 s · Garmin guess: lateral raise (64%) · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's14', label: 'Set 14 · 0 reps · 1 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's15', label: 'Set 15 · 6 reps · 74 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 's16', label: 'Set 16 · 12 reps · 99 s · unidentified · weight not recorded', fields: ['reps', 'weight', 'notes'] },
          { id: 'gt', label: 'Totals · 1:11:15 · 16 sets / 132 reps · HR 97/142 · Z1 26:26 · Z2 5:52 · Z3 0:17 · 419 kcal', fields: ['time', 'avgHr', 'notes'] },
        ],
      },
    ],
  };

  // Tue 12/15 · Week 10 · Garmin outdoor run, Easy Conditioning Day (Garmin name). No Marchon card received; not inventing a prescription.
  SESSIONS.w10_tue = {
    name: 'Easy Conditioning Day (run)',
    duration: 'Garmin 12/15 · start 7:48 AM PT · outdoor Alameda · 5.37 km / 3.34 mi · 41:50 elapsed (moving 41:39) · 7:47/km (12:32/mi, 7.70 km/h, 4.79 mph) · HR 136/159 · Z1 0:47 · Z2 21:15 · Z3 19:17 · Z4 0:03 · Z5 0 · 512 kcal · G 25404816379 · Easy Conditioning Day (Garmin name) · no Marchon card received',
    blocks: [
      {
        id: 'g', title: 'Garmin totals', meta: 'Running · 5.37 km / 3.34 mi · 41:50 · HR 136/159 · 512 kcal · G 25404816379',
        cues: 'Garmin Running G 25404816379 \"Alameda - Hybrid: Easy Conditioning Day -\", start 7:48:40 AM PT (15:48:40 UTC). 5.37 km (3.34 mi) in 41:50 elapsed (moving 41:39), 512 kcal. Elapsed pace 7:47/km (12:32/mi, 7.70 km/h, 4.79 mph); moving 7:46/km (12:29/mi, 7.73 km/h, 4.80 mph). HR avg 136 / max 159 (chest strap, max HR 200). Zones: Z1 0:47 - Z2 21:15 - Z3 19:17 - Z4 0:03 - Z5 0. Structure: opening 10:00 HR 129; 8:00 HR 137; 2:00 slower HR 133; 8:00 HR 139; 2:00 slower HR 135; 8:00 HR 140; 2:00 slower HR 131; final 1:50 HR 138. No Marchon card for Week 10 Tuesday is logged, so no prescription is invented. By HR this was easy: avg 136 is Z2, and the 8:00 efforts averaged 137 / 139 / 140, within the low to mid 140s that easy/base allows (RPE 4-5). Max 159 touched Z4 for 3 s in the opening km.',
        sets: [
          { id: 'gt', label: 'Total · 5.37 km / 3.34 mi · 41:50 · moving 41:39 · 7:47/km · 12:32/mi · 7.70 km/h · 4.79 mph · HR 136/159 · Z1 0:47 · Z2 21:15 · Z3 19:17 · Z4 0:03 · 512 kcal', fields: ['time', 'distance', 'avgHr', 'notes'] },
          { id: 'l1', label: 'Lap 1 · 1.00 km · 8:07 · 8:07/km · 13:03/mi · 7.40 km/h · 4.60 mph · HR 130/159', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l2', label: 'Lap 2 · 0.25 km · 1:53 · 7:28/km · 12:01/mi · 8.03 km/h · 4.99 mph · HR 123/126', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l3', label: 'Lap 3 · 1.00 km · 7:05 · 7:05/km · 11:23/mi · 8.48 km/h · 5.27 mph · HR 137/143', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l4', label: 'Lap 4 · 0.13 km · 0:55 · 6:58/km · 11:13/mi · 8.61 km/h · 5.35 mph · HR 139/145', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l5', label: 'Lap 5 · 0.22 km · 2:00 · 9:00/km · 14:30/mi · 6.66 km/h · 4.14 mph · HR 133/143', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l6', label: 'Lap 6 · 1.00 km · 7:35 · 7:35/km · 12:12/mi · 7.92 km/h · 4.92 mph · HR 139/147', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l7', label: 'Lap 7 · 0.06 km · 0:25 · 7:36/km · 12:14/mi · 7.90 km/h · 4.91 mph · HR 142/144', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l8', label: 'Lap 8 · 0.22 km · 2:00 · 9:15/km · 14:53/mi · 6.49 km/h · 4.03 mph · HR 135/143', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l9', label: 'Lap 9 · 1.00 km · 7:48 · 7:48/km · 12:33/mi · 7.69 km/h · 4.78 mph · HR 140/147', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l10', label: 'Lap 10 · 0.03 km · 0:12 · 7:49/km · 12:34/mi · 7.68 km/h · 4.77 mph · HR 141/142', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l11', label: 'Lap 11 · 0.21 km · 2:00 · 9:33/km · 15:23/mi · 6.28 km/h · 3.90 mph · HR 131/141', fields: ['time', 'avgHr', 'notes'] },
          { id: 'l12', label: 'Lap 12 · 0.25 km · 1:50 · 7:10/km · 11:33/mi · 8.36 km/h · 5.20 mph · HR 138/143', fields: ['time', 'avgHr', 'notes'] },
        ],
      },
    ],
  };

  // —— v2: normalize set fields ——
  // RIR blocks log RIR (not RPE); every run/row segment gets a time field; fixed-distance
  // row pieces (500m, 2000m) get a distance field so pace shows in /km and /mi.
  Object.keys(SESSIONS).forEach(sid => {
    const s = SESSIONS[sid];
    const lists = s.modality ? [s.blocksRun || [], s.blocksRow || []] : [s.blocks || []];
    lists.forEach(list => list.forEach(block => {
      const rir = /\bRIR\b/.test(block.meta || '');
      (block.sets || []).forEach(set => {
        let f = set.fields.slice();
        if (!s.modality && rir && f.includes('rpe')) { f = f.map(x => (x === 'rpe' ? 'rir' : x)); set.legacyRpe = true; }
        if (s.modality) {
          if (!f.includes('time') && (f.includes('distance') || f.includes('avgHr'))) {
            const i = f.indexOf('distance');
            f.splice(i >= 0 ? i + 1 : 0, 0, 'time');
          }
          if (!f.includes('distance') && f.includes('time') && (labelDistanceKm(set.label) != null || labelDistanceKm(block.meta) != null)) f.unshift('distance');
        }
        set.fields = f;
      });
    }));
  });

  const KPI_DEFS = [
    { key: '3rm_back_squat', label: '3RM Back Squat', unit: 'lb', session: 'sun' },
    { key: '3rm_strict_press', label: '3RM Strict Press', unit: 'lb', session: 'tue' },
    { key: '10min_tt', label: '10-min Max Distance', unit: 'km', session: 'wed' },
    { key: '2k_row', label: '2k Row', unit: 'time', session: 'wed' },
    { key: '3rm_deadlift', label: '3RM Deadlift', unit: 'lb', session: 'thu' },
  ];

  // —— State ——
  let state = loadState();
  let view = 'today';
  const TODAY_DAY = ALL_DAYS.find(d => d.date === REAL_TODAY);
  let selectedSessionId = (TODAY_DAY && state.todayOverrideDate !== REAL_TODAY) ? TODAY_DAY.id : (
    (state.todayOverrideSession && SESSIONS[state.todayOverrideSession]) ? state.todayOverrideSession : (
    REAL_TODAY === '2026-10-15' ? DEFAULT_SESSION_FOR_TODAY :
    (TODAY_DAY || {}).id || (REAL_TODAY >= WEEK12[0].date ? WEEK12[0].id : REAL_TODAY >= WEEK11[0].date ? WEEK11[0].id : REAL_TODAY >= WEEK10[0].date ? WEEK10[0].id : REAL_TODAY >= WEEK9[0].date ? WEEK9[0].id : REAL_TODAY >= WEEK8[0].date ? WEEK8[0].id : REAL_TODAY >= WEEK7[0].date ? WEEK7[0].id : REAL_TODAY >= WEEK6[0].date ? WEEK6[0].id : REAL_TODAY >= WEEK5[0].date ? WEEK5[0].id : REAL_TODAY >= WEEK4[0].date ? WEEK4[0].id : REAL_TODAY >= WEEK3[0].date ? WEEK3[0].id : REAL_TODAY >= WEEK2[0].date ? WEEK2[0].id : DEFAULT_SESSION_FOR_TODAY)
  ));
  function dayFor(id) { return ALL_DAYS.find(d => d.id === id); }
  let selectedWeek = (dayFor(selectedSessionId) || {}).week || 8;
  function weightUnitFor(sessionId) { return (SESSIONS[sessionId] && SESSIONS[sessionId].weightUnit) || 'lb'; }
  function kgToLbLabel(v) {
    const n = parseNum(v);
    return n == null ? '' : '= ' + (Math.round(n * 2.20462 * 10) / 10) + ' lb';
  }
  let openBlocks = new Set();

  function defaultState() {
    return {
      version: 2,
      logs: {}, // sessionId -> { modality, blocks: {blockId:{done,sets:{setId:{done,fields,updatedAt}}}}, notes, savedAt, updatedAt }
      todayOverrideSession: null,
      kpis: {},
      weighins: [], // [{id, measuredAt, weightLb, notes, deleted, updatedAt}]
      updatedAt: 0,
    };
  }

  function loadState() {
    let parsed = BOOT && BOOT.state ? BOOT.state : null;
    if (!parsed) {
      try { const raw = localStorage.getItem(STORAGE_KEY); parsed = raw ? JSON.parse(raw) : null; } catch (_) { parsed = null; }
    }
    if (!parsed || typeof parsed !== 'object') return defaultState();
    const merged = Object.assign(defaultState(), parsed);
    delete merged.unit; // v2: canonical km only; dual display always
    merged.version = 2;
    if (!merged.logs || typeof merged.logs !== 'object') merged.logs = {};
    if (!Array.isArray(merged.weighins)) merged.weighins = [];
    return merged;
  }

  /** Give every legacy (v1.x) log/set a timestamp so cloud merges are deterministic. */
  function stampMissingTimestamps() {
    const fallback = Date.parse(state.migratedAt || '') || Date.now();
    let stamped = 0;
    Object.keys(state.logs || {}).forEach(sid => {
      const log = state.logs[sid];
      if (!log || typeof log !== 'object') return;
      const base = Date.parse(log.savedAt || '') || fallback;
      if (!log.updatedAt) { log.updatedAt = base; stamped++; }
      Object.keys(log.blocks || {}).forEach(bid => {
        const sets = (log.blocks[bid] && log.blocks[bid].sets) || {};
        Object.keys(sets).forEach(k => { if (sets[k] && !sets[k].updatedAt) { sets[k].updatedAt = base; stamped++; } });
      });
    });
    (state.weighins || []).forEach(w => { if (!w.updatedAt) { w.updatedAt = Date.parse(w.measuredAt) || fallback; stamped++; } });
    return stamped;
  }

  // —— Change tracking → outbox rows ——
  const rowSigs = new Map();   // row key -> JSON signature of last saved/synced content
  const remoteTs = new Map();  // row key -> cloud client_updated_at (ms), learned on pull
  let syncStatus = { state: 'local-only', pending: 0 };

  function saveState() {
    const now = Date.now();
    state.updatedAt = now;
    const changed = [];
    collectRows().forEach(r => {
      if (rowSigs.get(r.key) !== r.sig) {
        rowSigs.set(r.key, r.sig);
        if (r.obj) r.obj.updatedAt = now;
        changed.push(r);
      }
    });
    const syncing = !!(window.HTSync && window.HTSync.configured);
    const items = syncing ? changed.map(outboxItem) : [];
    let p;
    if (window.HTStore) p = window.HTStore.commit(state, items);
    else {
      p = new Promise((resolve, reject) => {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); resolve(); } catch (e) { reject(e); }
      });
    }
    p.catch(() => toast('Could not save — storage full?'));
    if (items.length) window.HTSync.kick();
    paintSyncMarks();
    return p;
  }

  function outboxItem(r) {
    const ts = (r.obj && r.obj.updatedAt) || Date.now();
    return { key: r.key, table: r.table, row: Object.assign({}, r.row, { client_updated_at: new Date(ts).toISOString() }) };
  }

  function num(v, lo, hi, digits) {
    const n = parseNum(v);
    if (n == null) return null;
    if (lo != null && n < lo) return null;
    if (hi != null && n > hi) return null;
    const f = Math.pow(10, digits == null ? 2 : digits);
    return Math.round(n * f) / f;
  }

  function findBlockSet(sid, bid, setId) {
    const s = SESSIONS[sid];
    if (!s) return {};
    let lists = s.modality ? [['run', s.blocksRun || []], ['row', s.blocksRow || []]] : [[null, s.blocks || []]];
    const log = state.logs[sid];
    if (s.modality && log && log.modality === 'row') lists = lists.slice().reverse();
    for (const [mod, list] of lists) {
      const b = list.find(x => x.id === bid);
      if (b) return { block: b, set: (b.sets || []).find(x => x.id === setId), modality: mod };
    }
    return {};
  }

  function setRow(sid, bid, setId, sLog) {
    const { block, set } = findBlockSet(sid, bid, setId);
    const f = sLog.fields || {};
    const unit = weightUnitFor(sid);
    const w = num(f.weight, 0, 9999);
    const tgt = sLog.target || {};
    return {
      table: 'set_logs',
      row: {
        session_key: sid, block_id: bid, set_id: setId,
        block_title: block ? block.title : null, set_label: set ? set.label : null,
        done: !!sLog.done,
        weight: w, weight_unit: w != null ? unit : null,
        weight_lb: w != null ? (unit === 'kg' ? Math.round(w * 2.20462 * 100) / 100 : w) : null,
        reps: num(f.reps, 0, 9999, 1), rpe: num(f.rpe, 0, 10, 1), rir: num(f.rir, 0, 10, 1),
        target_reps: (set && targetReps(set)) || (tgt.reps ? String(tgt.reps) : null),
        target_load: tgt.weight ? String(tgt.weight) + ' ' + unit : null,
        notes: f.notes || null,
        fields: f,
      },
    };
  }

  function segmentRow(sid, bid, setId, sLog) {
    const { block, set, modality } = findBlockSet(sid, bid, setId);
    const f = sLog.fields || {};
    const km = num(f.distance, 0, 9999, 3);
    const sec = parseTimeToSec(f.time);
    const dur = sec != null && sec >= 0 && sec < 864000 ? Math.round(sec) : null;
    const pace = km && dur ? Math.round((dur / km) * 100) / 100 : null;
    const hr = num(f.avgHr, 30, 250, 0);
    return {
      table: 'segment_logs',
      row: {
        session_key: sid, block_id: bid, segment_id: setId,
        modality: modality || ((state.logs[sid] || {}).modality === 'row' ? 'row' : 'run'),
        block_title: block ? block.title : null, segment_label: set ? set.label : null,
        done: !!sLog.done,
        distance_km: km, time_text: f.time || null, duration_sec: dur,
        pace_sec_per_km: pace != null && pace < 999999 ? pace : null,
        avg_hr: hr, hr_target: set ? (hrTarget(set, block) || null) : null,
        rpe: num(f.rpe, 0, 10, 1), notes: f.notes || null,
        fields: f,
      },
    };
  }

  function mkRow(table, key, row, obj) { return { table, key, row, obj, sig: JSON.stringify(row) }; }

  function collectRows() {
    const out = [];
    Object.keys(state.logs || {}).forEach(sid => {
      const sess = SESSIONS[sid];
      const day = dayFor(sid);
      const log = state.logs[sid];
      if (!log || typeof log !== 'object') return;
      const blocks = log.blocks || {};
      const blocksDone = {};
      Object.keys(blocks).forEach(b => { if (blocks[b] && blocks[b].done) blocksDone[b] = true; });
      // set/segment rows carry their own data; a session row only when it holds something of its own
      const hasContent = log.notes || log.savedAt || Object.keys(blocksDone).length || log.modality === 'row';
      if (hasContent) {
        out.push(mkRow('sessions', 'sessions|' + sid, {
          session_key: sid,
          week: day ? day.week : null,
          session_date: day ? day.date : null,
          title: sess ? sess.name : (day ? day.title : null),
          modality: sess && sess.modality ? (log.modality === 'row' ? 'row' : 'run') : null,
          notes: log.notes || null,
          saved_at: log.savedAt || null,
          blocks_done: blocksDone,
        }, log));
      }
      Object.keys(blocks).forEach(bid => {
        const sets = (blocks[bid] && blocks[bid].sets) || {};
        Object.keys(sets).forEach(setId => {
          const sLog = sets[setId];
          if (!sLog || typeof sLog !== 'object') return;
          const r = sess && sess.modality ? segmentRow(sid, bid, setId, sLog) : setRow(sid, bid, setId, sLog);
          out.push(mkRow(r.table, r.table + '|' + sid + '|' + bid + '|' + setId, r.row, sLog));
        });
      });
    });
    (state.weighins || []).forEach(w => {
      if (!w || !w.id) return;
      out.push(mkRow('weigh_ins', 'weigh_ins|' + w.id, {
        id: w.id, measured_at: w.measuredAt, weight_lb: num(w.weightLb, 50.01, 699.99), notes: w.notes || null, deleted: !!w.deleted,
      }, w));
    });
    return out.filter(r => !(r.table === 'weigh_ins' && r.row.weight_lb == null));
  }

  /** After sign-in: queue every local row the cloud doesn't already have a newer copy of. */
  function backfill() {
    const items = [];
    collectRows().forEach(r => {
      rowSigs.set(r.key, r.sig);
      const localT = (r.obj && r.obj.updatedAt) || 0;
      const remoteT = remoteTs.get(r.key);
      if (remoteT == null || localT > remoteT) items.push(outboxItem(r));
    });
    if (!items.length) return Promise.resolve();
    return window.HTStore.commit(state, items);
  }

  /** Merge rows pulled from Supabase (last write wins on client_updated_at). */
  function mergeRemote(table, rows) {
    const merged = [];
    rows.forEach(row => {
      const t = Date.parse(row.client_updated_at) || 0;
      if (table === 'sessions') {
        const key = 'sessions|' + row.session_key;
        remoteTs.set(key, t);
        const cur = state.logs[row.session_key];
        if (cur && (cur.updatedAt || 0) >= t) return;
        const L = ensureLog(row.session_key);
        L.notes = row.notes || '';
        L.savedAt = row.saved_at || null;
        if (row.modality) L.modality = row.modality;
        L.blocks = L.blocks || {};
        const bd = row.blocks_done || {};
        Object.keys(L.blocks).forEach(b => { L.blocks[b].done = !!bd[b]; });
        Object.keys(bd).forEach(b => { if (!L.blocks[b]) L.blocks[b] = { done: true, sets: {} }; });
        L.updatedAt = t;
        merged.push(key);
      } else if (table === 'set_logs' || table === 'segment_logs') {
        const setId = row.set_id || row.segment_id;
        const key = table + '|' + row.session_key + '|' + row.block_id + '|' + setId;
        remoteTs.set(key, t);
        const cur = ((((state.logs[row.session_key] || {}).blocks || {})[row.block_id] || {}).sets || {})[setId];
        if (cur && (cur.updatedAt || 0) >= t) return;
        const L = ensureLog(row.session_key);
        if (!L.updatedAt) L.updatedAt = t;
        L.blocks = L.blocks || {};
        if (!L.blocks[row.block_id]) L.blocks[row.block_id] = { done: false, sets: {} };
        if (!L.blocks[row.block_id].sets) L.blocks[row.block_id].sets = {};
        L.blocks[row.block_id].sets[setId] = { done: !!row.done, fields: row.fields || {}, updatedAt: t };
        merged.push(key);
      } else if (table === 'weigh_ins') {
        const key = 'weigh_ins|' + row.id;
        remoteTs.set(key, t);
        const list = state.weighins || (state.weighins = []);
        const cur = list.find(w => w.id === row.id);
        if (cur && (cur.updatedAt || 0) >= t) return;
        const w = { id: row.id, measuredAt: row.measured_at, weightLb: Number(row.weight_lb), notes: row.notes || '', deleted: !!row.deleted, updatedAt: t };
        if (cur) Object.assign(cur, w); else list.push(w);
        merged.push(key);
      }
    });
    if (!merged.length) return;
    const set = new Set(merged);
    collectRows().forEach(r => { if (set.has(r.key)) rowSigs.set(r.key, r.sig); });
    window.HTStore.outboxDrop(merged);
    window.HTStore.commit(state, []);
    softRender();
  }

  /** Re-render unless the user is typing (then retry shortly). */
  let softTimer = null;
  function softRender() {
    clearTimeout(softTimer);
    const active = document.activeElement;
    if (active && /INPUT|TEXTAREA/.test(active.tagName) && root.contains(active)) {
      softTimer = setTimeout(softRender, 1500);
      return;
    }
    render();
  }

  function ensureLog(sessionId) {
    if (!state.logs[sessionId]) {
      state.logs[sessionId] = { modality: 'run', blocks: {}, notes: '', savedAt: null };
    }
    return state.logs[sessionId];
  }

  function getBlocks(sessionId) {
    const s = SESSIONS[sessionId];
    if (!s) return [];
    if (s.modality) {
      const log = ensureLog(sessionId);
      return log.modality === 'row' ? s.blocksRow : s.blocksRun;
    }
    return s.blocks || [];
  }

  // —— Units (canonical km; always show km + mi + both paces) ——
  const KM_PER_MI = 1.609344;

  function parseNum(v) {
    if (v == null || v === '') return null;
    const n = parseFloat(String(v).replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }

  /** Parse mm:ss, m:ss, or decimal minutes → total seconds */
  function parseTimeToSec(v) {
    if (v == null || v === '') return null;
    const s = String(v).trim();
    if (!s) return null;
    if (s.includes(':')) {
      const parts = s.split(':').map((p) => parseFloat(p));
      if (parts.some((p) => !Number.isFinite(p))) return null;
      if (parts.length === 2) return parts[0] * 60 + parts[1];
      if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
      return null;
    }
    const n = parseFloat(s);
    return Number.isFinite(n) ? n * 60 : null; // bare number = minutes
  }

  function formatPace(secPerUnit) {
    if (!Number.isFinite(secPerUnit) || secPerUnit <= 0 || secPerUnit > 3600) return null;
    const m = Math.floor(secPerUnit / 60);
    const s = Math.round(secPerUnit % 60);
    const adjM = s === 60 ? m + 1 : m;
    const adjS = s === 60 ? 0 : s;
    return adjM + ':' + String(adjS).padStart(2, '0');
  }

  function fmtDist(n, digits) {
    if (!Number.isFinite(n)) return null;
    const d = digits != null ? digits : (Math.abs(n) >= 10 ? 1 : 2);
    return n.toFixed(d).replace(/\.?0+$/, (m) => (m.startsWith('.') ? '' : m)); // keep meaningful decimals
  }
  function fmtDistFixed(n, digits) {
    if (!Number.isFinite(n)) return null;
    return Number(n).toFixed(digits);
  }

  /** From km (+ optional time) → "2.08 km · 4:49/km · 1.29 mi · 7:45/mi" */
  function formatDualDistance(km, timeStr) {
    const k = parseNum(km);
    if (k == null || k <= 0) return null;
    const mi = k / KM_PER_MI;
    const kmStr = fmtDistFixed(k, 2);
    const miStr = fmtDistFixed(mi, 2);
    const sec = parseTimeToSec(timeStr);
    let paceKm = null, paceMi = null;
    if (sec != null && sec > 0) {
      paceKm = formatPace(sec / k);
      paceMi = formatPace(sec / mi);
    }
    let out = kmStr + ' km';
    if (paceKm) out += ' · ' + paceKm + '/km';
    out += ' · ' + miStr + ' mi';
    if (paceMi) out += ' · ' + paceMi + '/mi';
    return out;
  }

  /** Static dual label for a known km value (targets) */
  function dualKmLabel(km, digits) {
    const k = parseNum(km);
    if (k == null) return '';
    const d = digits != null ? digits : 2;
    return fmtDistFixed(k, d) + ' km · ' + fmtDistFixed(k / KM_PER_MI, d) + ' mi';
  }

  /** Pace range dual: "6:50–7:10/km · 11:00–11:30/mi" */
  function dualPaceRange(paceKmLo, paceKmHi) {
    function toSec(p) {
      const [m, s] = p.split(':').map(Number);
      return m * 60 + s;
    }
    function fromSec(sec) {
      return formatPace(sec);
    }
    const lo = toSec(paceKmLo), hi = toSec(paceKmHi);
    // pace/mi = pace/km * KM_PER_MI
    const loMi = fromSec(lo * KM_PER_MI);
    const hiMi = fromSec(hi * KM_PER_MI);
    return paceKmLo + '–' + paceKmHi + '/km · ' + loMi + '–' + hiMi + '/mi';
  }

  function dualPace(paceKm) {
    const [m, s] = paceKm.split(':').map(Number);
    const sec = m * 60 + s;
    return paceKm + '/km · ' + formatPace(sec * KM_PER_MI) + '/mi';
  }

  // —— Toast ——
  let toastTimer;
  function toast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
  }

  // —— KPI extraction ——
  function refreshKpisFromLogs() {
    const kpis = Object.assign({}, state.kpis);
    ALL_DAYS.forEach(day => {
      const sess = SESSIONS[day.id];
      if (!sess) return;
      const log = state.logs[day.id];
      if (!log) return;
      const blocks = getBlocksForLog(day.id, log);
      blocks.forEach(block => {
        if (!block.kpi) return;
        const bLog = (log.blocks || {})[block.id];
        if (!bLog) return;
        block.sets.forEach(set => {
          if (!set.kpiField) return;
          const sLog = (bLog.sets || {})[set.id];
          if (!sLog || !sLog.fields) return;
          const f = sLog.fields;
          if (block.kpi === '10min_tt' && f.distance) {
            const dual = formatDualDistance(f.distance, f.time || '10:00');
            kpis['10min_tt'] = {
              value: f.distance, unit: 'km', extra: f.time || '', avgHr: f.avgHr || '',
              dual: dual, at: day.date, modality: log.modality
            };
          } else if (block.kpi === '2k_row' && f.time) {
            kpis['2k_row'] = { value: f.time, unit: 'time', avgHr: f.avgHr || '', at: day.date };
          } else if (f.weight) {
            kpis[block.kpi] = { value: f.weight, unit: 'lb', reps: f.reps || '3', rpe: f.rpe || '', at: day.date };
          }
        });
      });
    });
    state.kpis = kpis;
  }

  function getBlocksForLog(sessionId, log) {
    const s = SESSIONS[sessionId];
    if (!s) return [];
    if (s.modality) return (log.modality === 'row' ? s.blocksRow : s.blocksRun) || [];
    return s.blocks || [];
  }

  function sessionProgress(sessionId) {
    const blocks = getBlocks(sessionId);
    const log = ensureLog(sessionId);
    let total = 0, done = 0;
    blocks.forEach(b => {
      b.sets.forEach(set => {
        total++;
        const sLog = ((log.blocks || {})[b.id] || {}).sets || {};
        if (sLog[set.id] && sLog[set.id].done) done++;
      });
    });
    return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
  }

  // —— Render ——
  const root = document.getElementById('view-root');

  function render() {
    refreshKpisFromLogs();
    if (view === 'today') renderToday();
    else if (view === 'week') renderWeek();
    else if (view === 'kpi') renderKpi();
    else if (view === 'history') renderHistory();
    else renderMore();
    paintSyncMarks();
  }

  function renderToday() {
    const dayMeta = dayFor(selectedSessionId) || WEEK[3];
    const weekDays = WEEKS[selectedWeek].days;
    const sess = SESSIONS[selectedSessionId];
    const log = ensureLog(selectedSessionId);
    const prog = sessionProgress(selectedSessionId);
    const isShiftedToday = REAL_TODAY === '2026-10-15' && selectedSessionId === 'wed';

    let html = '';
    html += `<div class="card">
      <div class="row space">
        <div>
          <div class="muted">${formatDateLabel(REAL_TODAY)} · logging as · Wk ${dayMeta.week} ${dayMeta.dow} ${dayMeta.short}${sess.duration ? ' · ' + sess.duration : ''}</div>
          <h2 style="margin:4px 0 0">${escapeHtml(sess.name)}</h2>
        </div>
        ${sess.kpi ? `<span class="badge kpi">KPI</span>` : ''}
      </div>
      ${isShiftedToday ? `<p class="muted" style="margin:8px 0 0">Schedule shifted: doing Interval / 10-min TT today (calendar was Deadlift). Pick any session below.</p>` : ''}
      <div class="session-picker" style="margin-top:12px">
        ${Object.keys(WEEKS).map(w => `<button type="button" class="chip ${String(selectedWeek) === w ? 'active' : ''}" data-week="${w}">${WEEKS[w].label}</button>`).join('')}
      </div>
      <div class="session-picker" style="margin-top:8px">
        ${weekDays.map(d => `<button type="button" class="chip ${d.id === selectedSessionId ? 'active' : ''}" data-pick="${d.id}">${d.dow} · ${d.title.split(' ')[0]}${(d.id === 'wed' && REAL_TODAY === '2026-10-15') || (d.date === REAL_TODAY && REAL_TODAY !== '2026-10-15') ? ' ★' : ''}</button>`).join('')}
      </div>
      <div class="progress-bar"><span style="width:${prog.pct}%"></span></div>
      <div class="muted" style="margin-top:6px" data-prog-text>${prog.done}/${prog.total} sets · ${prog.pct}%</div>
    </div>`;
    html += weighinCardHtml();

    if (sess.modality) {
      html += `<div class="card row" style="gap:8px">
        <span class="muted" style="margin-right:4px">Modality</span>
        <button type="button" class="chip ${log.modality !== 'row' ? 'active' : ''}" data-mod="run">Run</button>
        <button type="button" class="chip ${log.modality === 'row' ? 'active' : ''}" data-mod="row">Row</button>
        <span class="muted" style="margin-left:auto;font-size:11px">Dist in km · shows mi + paces</span>
      </div>`;
    }

    if (log.modality !== 'row' || !sess.modality || selectedSessionId === 'fri' || sess.hrCard === 'tempo') html += hrTargetsHtml(selectedSessionId);
    if (sess.showTtTargets && log.modality !== 'row') {
      html += ttTargetsHtml();
    }

    const blocks = getBlocks(selectedSessionId);
    blocks.forEach(block => {
      html += renderBlock(selectedSessionId, block, log);
    });

    html += `<div class="card notes-area">
      <h3>Session notes</h3>
      <textarea id="session-notes" placeholder="How it felt, weather, sleep…">${escapeHtml(log.notes || '')}</textarea>
      <div class="row" style="margin-top:10px">
        <button type="button" class="btn primary lg" id="btn-save">Save session</button>
      </div>
    </div>`;

    if (sess.showTtTargets && log.modality !== 'row') {
      html += `<div class="card"><button type="button" class="btn lg" id="btn-open-tt-timer" style="width:100%">⏱ Start 10:00 TT Timer</button></div>`;
    }
    if (selectedSessionId === 'fri' || sess.hrCard === 'tempo' || sess.tempoTimer) {
      html += `<div class="card"><button type="button" class="btn lg" id="btn-open-tempo-timer" style="width:100%">⏱ Start Tempo Timer</button></div>`;
    }

    root.innerHTML = html;
    bindTodayEvents();
  }

  function hrTargetsHtml(id) {
    const z2 = dualPaceRange('7:30', '8:15');
    const card = (SESSIONS[id] || {}).hrCard;
    if (card === 'tempo') id = 'fri';
    if (card === 'easy2') {
      return `<div class="target-card hr-card easy">
        <h4>HR target · EASY / BASE (Z2)</h4>
        <ul>
          <li><strong>Easy (warm-up, cooldown): RPE 3–4, low Z2, HR under 139 bpm</strong> (~<span class="pace">${z2}</span>)</li>
          <li><strong>Base intervals: RPE 4–5</strong>, high Z2 — may touch low Z3 (~140)</li>
          <li>If HR drifts well above that: slow down. Don't chase pace.</li>
        </ul>
      </div>`;
    }
    if (card === 'pace3') {
      return `<div class="target-card hr-card hard">
        <h4>PACE TARGET · 8 × 400m @ TEST PACE</h4>
        <ul>
          <li><strong>Each 400m ≈ 1:56</strong> (hold 1:54–1:58) — test pace ~<span class="pace">${dualPace('4:49')}</span> (Oct 15 test)</li>
          <li>Back off if rep 1 is under 1:52. Jog the full 90 s, slowly.</li>
          <li><strong>Warm-up + cooldown: Z2, HR under 139</strong> (~<span class="pace">${z2}</span>). Strides build to about rep pace.</li>
        </ul>
        <h4>TREADMILL · 1% INCLINE</h4>
        <ul>
          <li><strong>Warm-up / cool-down: 4.5–5.0 mph</strong> (7.3–8.0 km/h) · 12:04–13:17/mi · 7:30–8:15/km · HR &lt;139</li>
          <li><strong>Strides: build 6.0 → ~7.7 mph</strong> (9.7 → 12.4 km/h) · 10:00 → 7:45/mi · 40 s jog ~4.5 mph (7.2 km/h)</li>
          <li><strong>400m reps: 7.7 mph (12.4 km/h)</strong> = 7:45/mi · 4:49/km · ~1:56/rep · band 7.6–7.9 mph (12.2–12.7 km/h) = 7:36–7:54/mi, ~1:53–1:58/rep</li>
          <li><strong>Recovery jog: 4.0–4.5 mph</strong> (6.4–7.2 km/h) · 13:20–15:00/mi · 8:17–9:19/km</li>
          <li>Tip: press the speed change ~5 s before each change.</li>
        </ul>
        <h4>TODAY'S NOTES · THU 10/29</h4>
        <ul>
          <li><strong>Run by pace today, not HR.</strong> Ignore HR caps on the reps, but keep the watch recording.</li>
          <li><strong>0% incline is fine:</strong> keep the same speeds. If 7.7 mph feels comfortable by rep 3, nudge to 7.8.</li>
          <li><strong>Too fast? Fall back to 7.3–7.5 mph</strong> (11.7–12.1 km/h) · ~8:00–8:13/mi · ~4:58–5:06/km · ~2:00–2:02 per 400m. Hold it even across all reps.</li>
          <li>Bad day: cut to 6 reps.</li>
        </ul>
      </div>`;
    }
    if (card === 'tempo3') {
      return `<div class="moderate-banner">⚠️ MODERATE — don't race it</div>
      <div class="target-card hr-card tempo">
        <h4>TARGETS · TEMPO CONDITIONING · SAT 10/31 (OUTSIDE)</h4>
        <ul>
          <li><strong>Easy (10 min warm-up, 2 min jogs, 10 min cool-down): 6:50–7:10/km</strong> · 11:00–11:30/mi · 5.2–5.5 mph · Zone 2, HR 119–138</li>
          <li><strong>Tempo (3 × 8 min): 5:40–5:55/km</strong> · 9:08–9:30/mi · 6.3–6.6 mph · Zone 3, HR 139–158</li>
          <li><strong>Aim for HR 148–158 on the tempo reps, hard cap 158.</strong> Comfortable moderate effort; ease off if HR hits 158.</li>
          <li>Tempo timer is preset to 8 min work · 2 min rest · 3 sets.</li>
          <li class="muted">Zones from max HR 200 (Garmin zones unchanged): Z2 119–138 · Z3 139–158 · Z4 159–178</li>
        </ul>
      </div>`;
    }
    if (card === 'easy3') {
      return `<div class="target-card hr-card easy">
        <h4>HR target · PROGRESSIVE EASY RUN (Z2)</h4>
        <ul>
          <li><strong>0–40 min: Z2, HR under 139 bpm</strong> (~<span class="pace">${z2}</span>)</li>
          <li><strong>40–50 min: slightly quicker</strong>, HR may drift but stays conversational and below Z3 (<139)</li>
          <li>Est. 6.06–6.67 km · 3.77–4.14 mi for the 50 min. Don't chase pace.</li>
        </ul>
      </div>`;
    }
    if (card === 'hard2') {
      return `<div class="target-card hr-card hard">
        <h4>HR target · RACE PACE INTERVALS (HARD)</h4>
        <ul>
          <li><strong>Warm-up + cooldown: Z2, HR under 139</strong> (~<span class="pace">${z2}</span>)</li>
          <li><strong>8 × 2 min @ race pace: HARD</strong> — ~<span class="pace">${dualPace('4:49')}</span> (Oct 15 TT pace) · ~${dualKmLabel(0.415)} per rep</li>
          <li>2 min easy jog between efforts. Strides = faster run, not all-out sprint.</li>
        </ul>
      </div>`;
    }
    if (id === 'mon') {
      return `<div class="target-card hr-card easy">
        <h4>HR target · EASY / BASE (Z2)</h4>
        <ul>
          <li><strong>HR under 139 bpm</strong> the whole run (warm-up, base, cooldown)</li>
          <li>Pace is whatever Z2 gives — roughly <span class="pace">${z2}</span></li>
          <li>If HR drifts above 138: slow down or walk briefly. Don't chase pace.</li>
          <li class="muted">Zones from max HR 200 (chest strap Fri 11/6; Garmin zones unchanged): Z2 119–138 · Z3 139–158 · Z4 159–178</li>
        </ul>
      </div>`;
    }
    if (id === 'fri') {
      return `<div class="moderate-banner">⚠️ MODERATE — don't race it</div>
      <div class="target-card hr-card tempo">
        <h4>HR target · TEMPO (Z3, moderate)</h4>
        <ul>
          <li><strong>Tempo reps: HR 139–158 bpm</strong> (Z3) · <strong>hard cap 158</strong></li>
          <li>Not hard. If HR reaches 158, ease off — Z4 (159+) is too much for this session.</li>
          <li>Oct 10 tempo work laps averaged 159–162 bpm (Z4) — that was too hard.</li>
          <li>Warm-up / jog recoveries / cooldown: Z2, HR under 139 (~<span class="pace">${z2}</span>)</li>
          <li class="muted">Zones from max HR 200 (chest strap Fri 11/6; Garmin zones unchanged): Z2 119–138 · Z3 139–158 · Z4 159–178</li>
        </ul>
      </div>`;
    }
    if (id === 'wed') {
      return `<div class="target-card hr-card hard">
        <h4>HR target · INTERVALS / TT (HARD)</h4>
        <ul>
          <li><strong>Warm-up + cooldown: Z2, HR under 139</strong> (~<span class="pace">${z2}</span>)</li>
          <li><strong>TT / strides: HARD</strong> — HR climbs into 180s, 190s by the finish</li>
        </ul>
      </div>`;
    }
    return '';
  }

  function ttTargetsHtml() {
    const goal = dualKmLabel(2.0);
    const stretch = dualKmLabel(2.06);
    const cp = dualKmLabel(1.0, 1) + ' at 5:00';
    const easy = dualPaceRange('7:30', '8:15');
    const first = dualPace('5:00');
    const mid = dualPaceRange('4:55', '4:58');
    const avgGoal = dualPaceRange('4:51', '5:00');
    return `<div class="target-card">
      <h4>Today’s TT targets</h4>
      <ul>
        <li><strong>Warm-up:</strong> 20 min easy Z2, <strong>HR under 139</strong> (~<span class="pace">${easy}</span>) · then 3×20s strides</li>
        <li><strong>TT goal:</strong> <span class="pace">${goal}</span> · stretch <span class="pace">${stretch}</span> (avg ~${avgGoal})</li>
        <li><strong>Pacing:</strong> first 2 min ~<span class="pace">${first}</span> (no faster than 4:58/km · ${dualPace('4:58').split(' · ')[1]} first min) · middle <span class="pace">${mid}</span> · push last 2 min</li>
        <li><strong>Checkpoint:</strong> ${cp}</li>
        <li><strong>HR (HARD):</strong> climbs into 180s, 190s at finish · Oct 1 mile was 7:43/mi (4:48/km) but went out ~6:45/mi (4:12/km) and faded — stay patient</li>
        <li><strong>Cooldown:</strong> 10 min easy · Z2 HR under 139</li>
      </ul>
    </div>`;
  }

  function renderBlock(sessionId, block, log) {
    const bLog = (log.blocks || {})[block.id] || { done: false, sets: {} };
    const isOpen = openBlocks.has(block.id) || !bLog.done;
    const openCls = isOpen ? 'open' : '';
    const doneCls = bLog.done ? 'done' : '';
    let html = `<div class="block ${openCls} ${doneCls}" data-block="${block.id}">
      <div class="block-head" data-toggle-block="${block.id}">
        <button type="button" class="check" data-block-done="${block.id}" aria-label="Mark block done">${bLog.done ? '✓' : ''}</button>
        <div style="flex:1">
          <div class="block-title">${escapeHtml(block.title)} ${block.kpi ? '<span class="badge kpi">KPI</span>' : ''}</div>
          <div class="block-meta">${escapeHtml(withUnits(block.meta || ''))}</div>
        </div>
        <span class="muted chev">${isOpen ? '▾' : '▸'}</span>
      </div>
      <div class="block-body">${block.cues ? `<p class="muted" style="margin:0 0 8px;font-size:12px">${escapeHtml(withUnits(block.cues))}</p>` : ''}`;

    block.sets.forEach(set => {
      const sLog = (bLog.sets || {})[set.id] || { done: false, fields: {} };
      const vals = sLog.fields || {};
      let fields = set.fields.slice();
      if (set.legacyRpe && vals.rpe != null && vals.rpe !== '' && !fields.includes('rpe')) fields.push('rpe'); // show RPE typed before v2
      const hr = fields.includes('avgHr') || (SESSIONS[sessionId] || {}).modality ? hrChip(set, block) : '';
      const isSeg = !!(SESSIONS[sessionId] || {}).modality;
      const tKey = (isSeg ? 'segment_logs' : 'set_logs') + '|' + sessionId + '|' + block.id + '|' + set.id;
      const numericCount = fields.filter(f => f !== 'notes').length;
      html += `<div class="set-row ${sLog.done ? 'is-done' : ''}" data-set-row="${block.id}|${set.id}">
        <button type="button" class="set-check ${sLog.done ? 'on' : ''}" data-set-done="${block.id}|${set.id}" aria-label="${sLog.done ? 'Undo set' : 'Log set'}">${sLog.done ? '✓' : ''}</button>
        <div class="set-main">
          <div class="set-label">${escapeHtml(withUnits(set.label))}${hr ? ` <span class="hr-chip">HR ${escapeHtml(hr)}</span>` : ''}</div>
          <div class="set-fields n${numericCount}">
            ${fields.map(f => fieldHtml(sessionId, block, set, f, vals)).join('')}
          </div>
          ${dualPreviewHtml(fields, displayValues(sessionId, block, set, vals), block.id, set.id, sessionId)}
          ${weightUnitFor(sessionId) === 'kg' && fields.includes('weight') ? `<div class="lb-line" id="lb-${block.id}-${set.id}">${escapeHtml(kgToLbLabel(displayValues(sessionId, block, set, vals).weight))}</div>` : ''}
          <div class="sync-mark" data-sync-key="${escapeAttr(tKey)}"></div>
        </div>
      </div>`;
    });

    html += `</div></div>`;
    return html;
  }

  /** Logged values, falling back to prefilled targets for display/preview. */
  function displayValues(sessionId, block, set, vals) {
    const out = Object.assign({}, vals);
    set.fields.forEach(f => {
      if (out[f] == null || String(out[f]) === '') {
        const pre = prefillFor(sessionId, block, set, f);
        if (pre) out[f] = pre;
      }
    });
    return out;
  }

  function dualPreviewHtml(fields, values, blockId, setId, sessionId) {
    if (!fields.includes('distance')) return '';
    const dual = formatDualDistance(values.distance, values.time);
    const id = `dual-${blockId}-${setId}`;
    const split = rowSplit(sessionId, values.distance, values.time);
    if (!dual) {
      return `<div class="dual-preview muted" id="${id}" data-dual-for="${blockId}|${setId}">Enter km (+ time) → km · /km · mi · /mi</div>`;
    }
    return `<div class="dual-preview" id="${id}" data-dual-for="${blockId}|${setId}"><span class="pace">${escapeHtml(dual + split)}</span></div>`;
  }

  /** Rowing: also show the /500m split. */
  function rowSplit(sessionId, km, time) {
    const log = state.logs[sessionId];
    if (!log || log.modality !== 'row' || !(SESSIONS[sessionId] || {}).modality) return '';
    const k = parseNum(km), sec = parseTimeToSec(time);
    if (!k || !sec) return '';
    const sp = formatPace(sec / (k * 2));
    return sp ? ' · ' + sp + '/500m' : '';
  }

  const FIELD_LABELS = {
    reps: 'Reps', rpe: 'RPE', rir: 'RIR', distance: 'Dist (km)', time: 'Time', avgHr: 'Avg HR', notes: 'Notes',
  };

  function fieldHtml(sessionId, block, set, field, values) {
    const blockId = block.id, setId = set.id;
    const key = `${sessionId}|${blockId}|${setId}|${field}`;
    const logged = values[field] != null && String(values[field]) !== '';
    const pre = logged ? '' : prefillFor(sessionId, block, set, field);
    const val = logged ? values[field] : pre;
    const unit = weightUnitFor(sessionId);
    const label = field === 'weight' ? 'Load (' + unit + ')' : (FIELD_LABELS[field] || field);
    const inputmode = ['weight', 'reps', 'rpe', 'rir', 'distance', 'avgHr'].includes(field) ? (field === 'reps' || field === 'avgHr' ? 'numeric' : 'decimal') : 'text';
    let ph = '';
    if (field === 'time') ph = 'mm:ss';
    else if (field === 'distance') ph = 'km';
    else if (field === 'avgHr') ph = hrTarget(set, block) || 'bpm';
    else if (field === 'rpe') { const m = (block.meta || '').match(/RPE\s*([\d\/–-]+)/); ph = m ? m[1] : '1–10'; }
    else if (field === 'rir') { const m = (block.meta || '').match(/([\d–-]+)\s*RIR/); ph = m ? m[1] : '0–3'; }
    const dualAttr = (field === 'distance' || field === 'time') ? ` data-dual-input="${blockId}|${setId}"` : '';
    const preAttr = pre ? ` data-prefill="${escapeAttr(pre)}"` : '';
    const cls = pre ? ' class="prefill"' : '';
    if (field === 'notes') {
      return `<label class="fld fld-notes">${label}<input type="text" data-field="${key}" value="${escapeAttr(val)}" placeholder="optional" autocomplete="off" /></label>`;
    }
    const input = `<input type="text" inputmode="${inputmode}" data-field="${key}"${dualAttr}${preAttr}${cls} value="${escapeAttr(val)}" placeholder="${escapeAttr(ph)}" autocomplete="off" aria-label="${escapeAttr(label)}" />`;
    if (field === 'weight' || field === 'reps') {
      const step = field === 'reps' ? 1 : (unit === 'kg' ? 2.5 : 5);
      return `<div class="fld fld-step"><span class="fld-label">${label}</span><div class="stepper">
        <button type="button" class="step" data-step="${key}" data-delta="${-step}" aria-label="${label} minus ${step}">−</button>
        ${input}
        <button type="button" class="step" data-step="${key}" data-delta="${step}" aria-label="${label} plus ${step}">+</button>
      </div></div>`;
    }
    return `<label class="fld">${label}${input}</label>`;
  }

  function updateDualPreview(blockId, setId) {
    const el = document.getElementById(`dual-${blockId}-${setId}`);
    if (!el) return;
    const distInp = root.querySelector(`[data-field="${selectedSessionId}|${blockId}|${setId}|distance"]`);
    const timeInp = root.querySelector(`[data-field="${selectedSessionId}|${blockId}|${setId}|time"]`);
    const dual = formatDualDistance(distInp && distInp.value, timeInp && timeInp.value);
    if (!dual) {
      el.className = 'dual-preview muted';
      el.textContent = 'Enter km (+ time) → km · /km · mi · /mi';
    } else {
      el.className = 'dual-preview';
      el.innerHTML = '<span class="pace">' + escapeHtml(dual + rowSplit(selectedSessionId, distInp && distInp.value, timeInp && timeInp.value)) + '</span>';
    }
  }

  // —— Targets / prefill ——
  // Week 2 sessions → the Week 1 session they repeat (for "last week's load" prefill)
  const PREV_SESSION = { w2_mon: 'sun', w2_tue: 'mon', w2_wed: 'tue', w2_fri: 'thu', w2_thu: 'wed', w2_sat: 'fri', w3_mon: 'w2_mon', w3_wed: 'w2_wed', w4_mon: 'w3_mon', w4_tue: 'w3_tue', w4_wed: 'w3_wed', w4_fri: 'w3_thu', w4_sun: 'w3_sat', w5_mon: 'w4_mon', w5_tue: 'w4_tue', w5_wed: 'w4_wed', w5_thu: 'w4_fri', w5_sat: 'w4_sun', w6_mon: 'w5_mon', w7_mon: 'w6_mon', w7_tue: 'w6_tue', w7_wed: 'w6_wed', w8_mon: 'w7_mon', w8_thu: 'w7_thu' };

  function setStem(setId) { return String(setId).replace(/\d+$/, ''); }

  function targetReps(set) {
    const l = set.label || '';
    let m = l.match(/(\d+)\s*reps?\b/i);
    if (m) return m[1];
    m = l.match(/·\s*(\d+)\s*[–-]\s*(\d+)(?!\s*(?:s\/m|min|km|m\b|s\b))/);
    if (m) return m[1];
    return '';
  }

  function labelDistanceKm(text) {
    const t = String(text || '');
    let m = t.match(/(\d+(?:\.\d+)?)\s*km\b/i);
    if (m) return parseFloat(m[1]);
    m = t.match(/(?:^|[^\/\d.:])(\d{3,5})\s?m\b(?![\/\w])/);
    if (m) return parseInt(m[1], 10) / 1000;
    return null;
  }

  function targetTimeText(set, block) {
    let m = String(set.label || '').match(/(\d+)\s*min\b/);
    if (m) return m[1] + ':00';
    if (block.kpi) { m = String(block.title || '').match(/(\d+)-min/); if (m) return m[1] + ':00'; }
    return '';
  }

  const HR_RE = /HR\s*~?\s*(<\s*~?\s*\d{2,3}|\d{2,3}\s*[–-]\s*\d{2,3})/;
  function hrFrom(text) {
    const m = String(text || '').match(HR_RE);
    return m ? m[1].replace(/\s+/g, '').replace('-', '–').replace('~', '') : '';
  }
  /** HR target for a segment: from its own label, else the block's (not for jogs/strides/rest). */
  function hrTarget(set, block) {
    const own = hrFrom(set.label);
    if (own) return own;
    if (/jog|stride|rest|cool/i.test(set.label || '')) return '';
    return hrFrom(block && block.meta);
  }
  /** Chip only when the label doesn't already say the HR target. */
  function hrChip(set, block) { return hrFrom(set.label) ? '' : hrTarget(set, block); }

  function loggedField(sid, bid, setId, f) {
    const v = (((((state.logs[sid] || {}).blocks || {})[bid] || {}).sets || {})[setId] || {}).fields;
    return v && v[f] != null && String(v[f]).trim() !== '' ? String(v[f]) : null;
  }

  function convertLoad(v, from, to) {
    const n = parseNum(v);
    if (n == null || from === to) return v;
    const out = from === 'lb' ? n / 2.20462 : n * 2.20462;
    return String(Math.round(out * 10) / 10);
  }

  /** Target value to prefill (reps/load for lifts; time/distance for segments). Never HR/RPE. */
  function prefillFor(sid, block, set, field) {
    if (block.kpi === '10min_tt' && field === 'distance') return '';
    if (block.kpi === '2k_row' && field === 'time') return '';
    const stem = setStem(set.id);
    if (field === 'weight' || field === 'reps') {
      if (field === 'reps') { const t = targetReps(set); if (t) return t; }
      const idx = block.sets.indexOf(set);
      for (let i = idx - 1; i >= 0; i--) {
        const s2 = block.sets[i];
        if (setStem(s2.id) !== stem) continue;
        const v = loggedField(sid, block.id, s2.id, field);
        if (v) return v;
      }
      if (field === 'weight' && !block.kpi) {
        const prev = PREV_SESSION[sid];
        const pb = prev && SESSIONS[prev] ? (SESSIONS[prev].blocks || []).find(b => b.id === block.id) : null;
        if (pb && !pb.kpi) {
          let v = loggedField(prev, pb.id, set.id, 'weight');
          for (let i = pb.sets.length - 1; !v && i >= 0; i--) {
            if (setStem(pb.sets[i].id) === stem) v = loggedField(prev, pb.id, pb.sets[i].id, 'weight');
          }
          if (v) return convertLoad(v, weightUnitFor(prev), weightUnitFor(sid));
        }
      }
      return '';
    }
    if (field === 'time') return targetTimeText(set, block);
    if (field === 'distance') { const km = labelDistanceKm(set.label); return km != null ? String(km) : ''; }
    return '';
  }

  /** Append mi / min-per-mi to any km, m, or /km value in plan text that lacks them. */
  function withUnits(text) {
    if (!text) return text || '';
    let s = String(text);
    const toSec = p => { const [m, x] = p.split(':').map(Number); return m * 60 + x; };
    s = s.replace(/(\d{1,2}:\d{2})(?:\s*[–-]\s*(\d{1,2}:\d{2}))?\s*\/km(?!\s*(?:·|\/|\(|,)\s*~?\d{1,2}:\d{2}(?:\s*[–-]\s*\d{1,2}:\d{2})?\s*\/mi)/g,
      (m, a, b) => m + ' (' + formatPace(toSec(a) * KM_PER_MI) + (b ? '–' + formatPace(toSec(b) * KM_PER_MI) : '') + '/mi)');
    s = s.replace(/(\d+(?:\.\d+)?)\s?km\b(?!\/h)(?!\s*(?:\/|·|\(|,)\s*~?\d+(?:\.\d+)?\s*mi\b)/g,
      (m, n) => m + ' (' + fmtDistFixed(parseFloat(n) / KM_PER_MI, 2) + ' mi)');
    s = s.replace(/(^|[^\/\d.:])(\d{3,5})\s?m\b(?![\/\w])/g,
      (m, pre, n) => { const km = parseInt(n, 10) / 1000; return pre + n + 'm (' + fmtDistFixed(km, 2) + ' km · ' + fmtDistFixed(km / KM_PER_MI, 2) + ' mi)'; });
    return s;
  }

  function secToTime(sec) {
    sec = Math.round(sec);
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), x = sec % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0');
  }

  function historyDualSummary(sid, log) {
    const sess = SESSIONS[sid];
    if (!sess || !log) return '';
    const blocks = getBlocksForLog(sid, log);
    const fieldsOf = (b, st) => ((((log.blocks || {})[b.id] || {}).sets || {})[st.id] || {}).fields || {};
    if (sess.modality) {
      let km = 0, sec = 0, timed = true, any = false;
      blocks.forEach(b => b.sets.forEach(st => {
        const f = fieldsOf(b, st);
        const k = parseNum(f.distance);
        if (k && k > 0) {
          any = true; km += k;
          const t = parseTimeToSec(f.time);
          if (t) sec += t; else timed = false;
        }
      }));
      if (!any) return '';
      return 'Total ' + formatDualDistance(km, timed && sec ? secToTime(sec) : '');
    }
    let best = null;
    blocks.forEach(b => b.sets.forEach(st => {
      const f = fieldsOf(b, st);
      const w = parseNum(f.weight);
      if (w != null && (!best || w > best.w)) best = { w, reps: f.reps, title: b.title };
    }));
    if (!best) return '';
    const unit = weightUnitFor(sid);
    return 'Top: ' + best.title.replace(/^[A-Z]\.\s*/, '') + ' ' + best.w + ' ' + unit +
      (unit === 'kg' ? ' (' + Math.round(best.w * 2.20462 * 10) / 10 + ' lb)' : '') + (best.reps ? ' × ' + best.reps : '');
  }

  // —— Weigh-in ——
  function activeWeighins() {
    return (state.weighins || []).filter(w => !w.deleted).sort((a, b) => String(b.measuredAt).localeCompare(String(a.measuredAt)));
  }
  function weighinCardHtml() {
    const last = activeWeighins()[0];
    const v = last ? String(last.weightLb) : '';
    return `<div class="card weigh-card">
      <div class="row space"><h3 style="margin:0">Weigh-in</h3><span class="muted" id="weigh-last">${last ? 'Last ' + escapeHtml(v) + ' lb · ' + escapeHtml(formatTime(last.measuredAt)) : 'No weigh-ins yet'}</span></div>
      <div class="weigh-row">
        <div class="stepper">
          <button type="button" class="step" data-wstep="-0.2" aria-label="minus 0.2 lb">−</button>
          <input type="text" inputmode="decimal" id="weigh-input" value="${escapeAttr(v)}" placeholder="lb" aria-label="Body weight (lb)" autocomplete="off" />
          <button type="button" class="step" data-wstep="0.2" aria-label="plus 0.2 lb">+</button>
        </div>
        <span class="unit">lb</span>
        <button type="button" class="btn primary" id="btn-weigh">Log</button>
      </div>
      <div class="muted weigh-kg" id="weigh-kg">${v ? '= ' + (Math.round(parseNum(v) / 2.20462 * 10) / 10) + ' kg' : ''}</div>
    </div>`;
  }
  function newId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
  }
  function bindWeighin() {
    const inp = document.getElementById('weigh-input');
    if (!inp) return;
    const kg = document.getElementById('weigh-kg');
    const paint = () => { const n = parseNum(inp.value); kg.textContent = n ? '= ' + (Math.round(n / 2.20462 * 10) / 10) + ' kg' : ''; };
    inp.addEventListener('input', paint);
    inp.addEventListener('focus', () => inp.select());
    root.querySelectorAll('[data-wstep]').forEach(b => b.addEventListener('click', () => {
      const n = parseNum(inp.value) || (activeWeighins()[0] || {}).weightLb || 0;
      inp.value = String(Math.round((n + Number(b.getAttribute('data-wstep'))) * 10) / 10);
      paint();
    }));
    document.getElementById('btn-weigh').addEventListener('click', () => {
      const n = parseNum(inp.value);
      if (n == null || n <= 50 || n >= 700) { toast('Enter weight in lb'); inp.focus(); return; }
      state.weighins = state.weighins || [];
      state.weighins.push({ id: newId(), measuredAt: new Date().toISOString(), weightLb: Math.round(n * 10) / 10, notes: '', deleted: false, updatedAt: Date.now() });
      saveState();
      toast('Weigh-in saved · ' + (Math.round(n * 10) / 10) + ' lb');
      const last = document.getElementById('weigh-last');
      if (last) last.textContent = 'Last ' + (Math.round(n * 10) / 10) + ' lb · ' + formatTime(new Date().toISOString());
      inp.blur();
    });
  }

  // —— Sync status UI ——
  function syncKeyHasData(key) {
    const parts = key.split('|');
    const sLog = ((((state.logs[parts[1]] || {}).blocks || {})[parts[2]] || {}).sets || {})[parts[3]];
    if (!sLog) return false;
    return !!sLog.done || Object.keys(sLog.fields || {}).some(k => String(sLog.fields[k] || '') !== '');
  }
  function paintSyncMarks() {
    const configured = !!(window.HTSync && window.HTSync.configured);
    const pending = window.HTStore ? window.HTStore.pendingKeys : new Set();
    const signedIn = !!(window.HTSync && window.HTSync.signedIn);
    root.querySelectorAll('[data-sync-key]').forEach(el => {
      const key = el.getAttribute('data-sync-key');
      if (!syncKeyHasData(key)) { el.textContent = ''; el.className = 'sync-mark'; return; }
      if (configured && signedIn && !pending.has(key)) { el.textContent = '✓ synced'; el.className = 'sync-mark synced'; }
      else { el.textContent = '● saved on phone'; el.className = 'sync-mark local'; }
    });
    paintSyncPill();
  }
  function paintSyncPill() {
    const pill = document.getElementById('sync-pill');
    if (!pill) return;
    const st = (window.HTSync && window.HTSync.status) || { state: 'local-only' };
    const n = st.pending || 0;
    const map = {
      'local-only': ['On phone', 'local'],
      'starting': ['Saved', 'local'],
      'signed-out': [n ? n + ' on phone · sign in' : 'Sign in to sync', 'warn'],
      'offline': [n ? 'Offline · ' + n + ' queued' : 'Offline · saved', 'warn'],
      'syncing': [n ? 'Syncing ' + n + '…' : 'Syncing…', 'busy'],
      'synced': ['✓ Synced', 'ok'],
      'error': [n ? 'Retrying · ' + n + ' queued' : 'Sync error', 'err'],
    };
    const [txt, cls] = map[st.state] || ['Saved', 'local'];
    pill.textContent = txt;
    pill.className = 'sync-pill ' + cls;
    pill.title = st.error ? 'Last error: ' + st.error : 'Every tap is saved on this phone first';
  }

  // re-apply prefills in a block after an earlier set changed
  function refreshPrefills(blockId) {
    const sid = selectedSessionId;
    const { block } = findBlockSet(sid, blockId, '');
    if (!block) return;
    root.querySelectorAll(`[data-block="${blockId}"] input.prefill[data-field]`).forEach(inp => {
      const [, , setId, field] = inp.getAttribute('data-field').split('|');
      const set = block.sets.find(x => x.id === setId);
      if (!set) return;
      const pre = prefillFor(sid, block, set, field);
      inp.value = pre;
      inp.setAttribute('data-prefill', pre);
      if (field === 'weight') { const el = document.getElementById(`lb-${blockId}-${setId}`); if (el && weightUnitFor(sid) === 'kg') el.textContent = kgToLbLabel(pre); }
    });
  }

  function bindTodayEvents() {
    root.querySelectorAll('[data-week]').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedWeek = Number(btn.getAttribute('data-week'));
        render();
      });
    });
    root.querySelectorAll('[data-field$="|weight"]').forEach(inp => {
      inp.addEventListener('input', () => {
        const [sid, bid, setId] = inp.getAttribute('data-field').split('|');
        const el = document.getElementById(`lb-${bid}-${setId}`);
        if (el && weightUnitFor(sid) === 'kg') el.textContent = kgToLbLabel(inp.value);
      });
    });
    root.querySelectorAll('[data-pick]').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedSessionId = btn.getAttribute('data-pick');
        state.todayOverrideSession = selectedSessionId;
        state.todayOverrideDate = REAL_TODAY;
        openBlocks = new Set();
        saveState();
        render();
      });
    });
    root.querySelectorAll('[data-mod]').forEach(btn => {
      btn.addEventListener('click', () => {
        ensureLog(selectedSessionId).modality = btn.getAttribute('data-mod');
        openBlocks = new Set();
        saveState();
        render();
      });
    });
    root.querySelectorAll('[data-dual-input]').forEach(inp => {
      const sync = () => {
        persistField(inp);
        const pair = inp.getAttribute('data-dual-input').split('|');
        updateDualPreview(pair[0], pair[1]);
      };
      inp.addEventListener('input', sync);
      inp.addEventListener('change', sync);
    });
    root.querySelectorAll('[data-toggle-block]').forEach(el => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-block-done]')) return;
        const id = el.getAttribute('data-toggle-block');
        const block = el.closest('.block');
        if (openBlocks.has(id)) { openBlocks.delete(id); block.classList.remove('open'); }
        else { openBlocks.add(id); block.classList.add('open'); }
        // update chevron
        const chev = el.querySelector('.muted:last-child');
        if (chev && (chev.textContent === '▾' || chev.textContent === '▸')) {
          chev.textContent = openBlocks.has(id) ? '▾' : '▸';
        }
      });
    });
    root.querySelectorAll('[data-block-done]').forEach(el => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = el.getAttribute('data-block-done');
        const log = ensureLog(selectedSessionId);
        if (!log.blocks[id]) log.blocks[id] = { done: false, sets: {} };
        log.blocks[id].done = !log.blocks[id].done;
        saveState();
        render();
      });
    });
    root.querySelectorAll('[data-set-done]').forEach(el => {
      el.addEventListener('click', () => {
        const [blockId, setId] = el.getAttribute('data-set-done').split('|');
        const log = ensureLog(selectedSessionId);
        if (!log.blocks[blockId]) log.blocks[blockId] = { done: false, sets: {} };
        if (!log.blocks[blockId].sets) log.blocks[blockId].sets = {};
        if (!log.blocks[blockId].sets[setId]) log.blocks[blockId].sets[setId] = { done: false, fields: {} };
        const sLog = log.blocks[blockId].sets[setId];
        sLog.fields = sLog.fields || {};
        const row = el.closest('.set-row');
        // write whatever is in the row (typed values + confirmed prefills) in the same save
        row.querySelectorAll('input[data-field]').forEach(inp => {
          const field = inp.getAttribute('data-field').split('|')[3];
          if (inp.classList.contains('prefill')) {
            if (!sLog.done && inp.value !== '') {
              sLog.fields[field] = inp.value;
              sLog.target = sLog.target || {};
              if (field === 'weight' || field === 'reps') sLog.target[field] = inp.getAttribute('data-prefill');
              inp.classList.remove('prefill');
              inp.removeAttribute('data-prefill');
            }
          } else if (inp.value !== (sLog.fields[field] || '')) {
            sLog.fields[field] = inp.value;
          }
        });
        sLog.done = !sLog.done;
        saveState();
        el.classList.toggle('on', sLog.done);
        el.textContent = sLog.done ? '✓' : '';
        el.setAttribute('aria-label', sLog.done ? 'Undo set' : 'Log set');
        row.classList.toggle('is-done', sLog.done);
        if (sLog.done && navigator.vibrate) { try { navigator.vibrate(15); } catch (_) {} }
        refreshPrefills(blockId);
        const prog = sessionProgress(selectedSessionId);
        const bar = root.querySelector('.progress-bar > span');
        if (bar) bar.style.width = prog.pct + '%';
        const pt = root.querySelector('[data-prog-text]');
        if (pt) pt.textContent = `${prog.done}/${prog.total} sets · ${prog.pct}%`;
      });
    });
    root.querySelectorAll('[data-step]').forEach(btn => {
      btn.addEventListener('click', () => {
        const inp = root.querySelector(`[data-field="${btn.getAttribute('data-step')}"]`);
        if (!inp) return;
        const delta = Number(btn.getAttribute('data-delta'));
        const cur = parseNum(inp.value);
        const next = Math.max(0, Math.round(((cur == null ? 0 : cur) + delta) * 100) / 100);
        inp.value = String(next);
        inp.classList.remove('prefill');
        inp.removeAttribute('data-prefill');
        persistField(inp);
        const [sid, bid, setId, field] = inp.getAttribute('data-field').split('|');
        if (field === 'weight') { const el = document.getElementById(`lb-${bid}-${setId}`); if (el && weightUnitFor(sid) === 'kg') el.textContent = kgToLbLabel(inp.value); }
      });
    });
    root.querySelectorAll('[data-field]').forEach(inp => {
      let t = null;
      inp.addEventListener('focus', () => { try { inp.select(); } catch (_) {} });
      inp.addEventListener('input', () => {
        inp.classList.remove('prefill');
        inp.removeAttribute('data-prefill');
        clearTimeout(t);
        t = setTimeout(() => persistField(inp), 300);
      });
      inp.addEventListener('change', () => { clearTimeout(t); persistField(inp); });
      inp.addEventListener('blur', () => { clearTimeout(t); persistField(inp); });
    });
    bindWeighin();
    const notes = document.getElementById('session-notes');
    if (notes) {
      let nt = null;
      const saveNotes = () => { clearTimeout(nt); const log = ensureLog(selectedSessionId); if (log.notes !== notes.value) { log.notes = notes.value; saveState(); } };
      notes.addEventListener('input', () => { clearTimeout(nt); nt = setTimeout(saveNotes, 400); });
      notes.addEventListener('change', saveNotes);
      notes.addEventListener('blur', saveNotes);
    }
    const saveBtn = document.getElementById('btn-save');
    if (saveBtn) {
      saveBtn.addEventListener('click', () => {
        root.querySelectorAll('[data-field]').forEach(persistField);
        const log = ensureLog(selectedSessionId);
        if (notes) log.notes = notes.value;
        log.savedAt = new Date().toISOString();
        refreshKpisFromLogs();
        saveState();
        toast('Session saved');
        // soft refresh progress
        render();
      });
    }
    const ttBtn = document.getElementById('btn-open-tt-timer');
    if (ttBtn) ttBtn.addEventListener('click', () => openTimer('tt'));
    const tempoBtn = document.getElementById('btn-open-tempo-timer');
    if (tempoBtn) tempoBtn.addEventListener('click', () => {
      const tt = (SESSIONS[selectedSessionId] || {}).tempoTimer;
      if (tt) {
        document.getElementById('tempo-work').value = tt.work;
        document.getElementById('tempo-rest').value = tt.rest;
        document.getElementById('tempo-sets').value = tt.sets;
      }
      openTimer('tempo');
    });
  }

  function persistField(inp) {
    const key = inp.getAttribute('data-field');
    if (!key) return;
    if (inp.classList.contains('prefill')) return; // untouched target — only saved when the set is confirmed
    const [sessionId, blockId, setId, field] = key.split('|');
    const log = ensureLog(sessionId);
    if (!log.blocks[blockId]) log.blocks[blockId] = { done: false, sets: {} };
    if (!log.blocks[blockId].sets) log.blocks[blockId].sets = {};
    const existing = log.blocks[blockId].sets[setId];
    if (!existing && inp.value === '') return;
    if (!existing) log.blocks[blockId].sets[setId] = { done: false, fields: {} };
    const sLog = log.blocks[blockId].sets[setId];
    sLog.fields = sLog.fields || {};
    if ((sLog.fields[field] == null ? '' : String(sLog.fields[field])) === inp.value) return;
    sLog.fields[field] = inp.value;
    saveState();
    if (field === 'weight' || field === 'reps') refreshPrefills(blockId);
  }

  function renderWeek() {
    let html = `<div class="card"><h2>Phase 6 · ${WEEKS[selectedWeek].label}</h2><p class="muted" style="margin:0">${WEEKS[selectedWeek].range} · Coach Patrick James</p>
      <div class="session-picker" style="margin-top:10px">${Object.keys(WEEKS).map(w => `<button type="button" class="chip ${String(selectedWeek) === w ? 'active' : ''}" data-week="${w}">${WEEKS[w].label}</button>`).join('')}</div></div>`;
    WEEKS[selectedWeek].days.forEach(d => {
      const prog = sessionProgress(d.id);
      const isToday = d.date === REAL_TODAY;
      const shifted = isToday && REAL_TODAY === '2026-10-15';
      html += `<button type="button" class="week-day ${isToday ? 'today' : ''}" data-goto="${d.id}">
        <div class="dow"><div class="d">${d.date.slice(-2)}</div><div class="w">${d.dow}</div></div>
        <div class="info">
          <div class="name">${escapeHtml(d.title)}${d.kpi ? ' · KPI' : ''}</div>
          <div class="muted">${escapeHtml(d.subtitle)}${shifted ? ' · doing TT today ★' : ''}</div>
          <div class="progress-bar"><span style="width:${prog.pct}%"></span></div>
        </div>
        ${prog.pct === 100 ? '<span class="badge ok">Done</span>' : `<span class="muted">${prog.pct}%</span>`}
      </button>`;
    });
    root.innerHTML = html;
    root.querySelectorAll('[data-week]').forEach(btn => {
      btn.addEventListener('click', () => { selectedWeek = Number(btn.getAttribute('data-week')); render(); });
    });
    root.querySelectorAll('[data-goto]').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedSessionId = btn.getAttribute('data-goto');
        state.todayOverrideSession = selectedSessionId;
        state.todayOverrideDate = REAL_TODAY;
        view = 'today';
        setActiveTab('today');
        saveState();
        render();
      });
    });
  }

  function renderKpi() {
    refreshKpisFromLogs();
    let html = `<div class="card"><h2>KPI Results</h2><p class="muted" style="margin:0">Auto-filled from logged sets</p></div><div class="kpi-grid">`;
    KPI_DEFS.forEach(def => {
      const k = state.kpis[def.key];
      let value = '—';
      let sub = 'Not logged yet';
      if (k && k.value) {
        if (def.key === '10min_tt') {
          value = k.dual || formatDualDistance(k.value, k.extra || '10:00') || `${k.value} km`;
          sub = [k.extra && `time ${k.extra}`, k.avgHr && `HR ${k.avgHr}`, k.at].filter(Boolean).join(' · ');
        } else if (def.key === '2k_row') {
          value = k.value;
          sub = [k.avgHr && `HR ${k.avgHr}`, k.at].filter(Boolean).join(' · ');
        } else {
          value = `${k.value} ${k.unit || 'lb'}`;
          sub = [k.reps && `${k.reps} reps`, k.rpe && `RPE ${k.rpe}`, k.at].filter(Boolean).join(' · ');
        }
      }
      const valueCls = def.key === '10min_tt' ? 'value dual' : 'value';
      html += `<div class="kpi-card"><div class="label">${escapeHtml(def.label)}</div><div class="${valueCls}">${escapeHtml(value)}</div><div class="sub">${escapeHtml(sub)}</div></div>`;
    });
    html += `</div>`;
    html += `<div class="card"><h2>All-time back squat PRs</h2><p class="muted" style="margin:0">From the Marchon app history (Terry 11/23). These are all-time PRs, not current Phase 6 working maxes.</p>
      <p style="margin:10px 0 0"><strong>2RM</strong> 159 kg (350.5 lb)</p>
      <p style="margin:4px 0 0"><strong>3RM</strong> 163.3 kg (360 lb) · also on file from 2026-05-08</p>
      <p style="margin:4px 0 0"><strong>5RM</strong> 150 kg (330.7 lb)</p>
      <p style="margin:10px 0 0"><strong>Phase 6 KPI</strong> (Mon 10/12): 142.88 kg (315 lb) × 3 @ RPE 9 (previously rounded 142.9 kg)</p>
      <p style="margin:4px 0 0"><strong>Most recent confirmed 3</strong> (Mon 11/16): 138.3 kg (305 lb) × 3 · regular gym</p>
      <p class="muted" style="margin:10px 0 0">Mon 11/23 (unconfirmed): top set 152 kg (335 lb), presumably 3 reps; back-off 1 at 124.7 kg (275 lb). Back-off 2 and accessories pending. Above the planned 138–143 kg window; not a confirmed 3RM until reps are confirmed.</p>
    </div>`;
    html += `<div class="card"><h2>Phase 6 strict press KPI</h2>
      <p style="margin:10px 0 0"><strong>3RM</strong> 83.9 kg (185 lb) × 3 · Wed 10/14 (KPI) · tied Wed 11/25 (hard)</p>
      <p class="muted" style="margin:4px 0 0">11/25 back-offs: 70.3 kg (155 lb) × 3, twice (set 2 assumed). About 84% of 185, in the 80–90% band.</p>
    </div>`;
    root.innerHTML = html;
  }

  // Pre-Phase 6 completed sets from Remy's Training Log (imported 2026-10-30; read-only, not synced).
  // Source: fitness repo data/imports/remy_2026-10-30/sets.csv. Reps '?' = set marked done without reps.
  const PRE_PHASE6_SETS = [{"date": "2026-09-23", "title": "Remy workout 1 · bench loads confirmed by Terrance 10/30", "items": [["Barbell Bench Press", "115.7 kg (255 lb) × 2 @8 (×2), 124.7 kg (275 lb) × 2 @8 (×3)"], ["Front Foot Elevated Barbell Split Squat", "56.7 kg (125 lb) × 7 (×3)"], ["Narrow Grip Cable Lat Pulldown", "40.8 kg (90 lb) × 10, 45.4 kg (100 lb) × 7, 47.6 kg (105 lb) × 7"], ["Cable Lean-Away Lateral Raise", "4.5 kg (10 lb) × 7 (×3)"], ["DB Skull Crusher", "20.4 kg (45 lb) × 7 (×3)"], ["Barbell Curl", "27.2 kg (60 lb) × 7, 29.5 kg (65 lb) × ?, 29.5 kg (65 lb) × 7"], ["Machine Calf Raise", "40.8 kg (90 lb) × 8, 20.4 kg (45 lb) × 8 (×2)"]]}, {"date": "2026-09-28", "title": "Remy workout 860 · front squat test", "items": [["Barbell Front Squat", "20 kg (44 lb) × 10, 60 kg (132 lb) × 8, 74.8 kg (165 lb) × 5, 100 kg (220 lb) × 3, 115.7 kg (255 lb) × 1, 120.2 kg (265 lb) × 3 @10"], ["Smith Machine Behind-the-Neck Press", "43.1 kg (95 lb) × 5, 52.2 kg (115 lb) × 5 (×2)"], ["DB Chest-Supported Upper Back Row", "27.2 kg (60 lb) × 7, 27.2 kg (60 lb) × ? (×2)"], ["Machine Lying Prone Hamstring Curl", "60 kg (132 lb) × 10 (×3)"], ["DB Preacher Curl", "13.6 kg (30 lb) × 7 (×2), 15.9 kg (35 lb) × 7"], ["Strict Dip", "BW × 7 (×3)"]]}, {"date": "2026-09-30", "title": "Remy workout 858 · bench test", "items": [["Barbell Bench Press", "20 kg (44 lb) × 10, 61.2 kg (135 lb) × 8, 79.4 kg (175 lb) × 5, 102.1 kg (225 lb) × 3, 111.1 kg (245 lb) × 1, 122.5 kg (270 lb) × 5 @10"], ["Front Foot Elevated Barbell Split Squat", "61.2 kg (135 lb) × ? (×3)"], ["Narrow Grip Cable Lat Pulldown", "45.4 kg (100 lb) × 7, 45.4 kg (100 lb) × ? (×2)"], ["Cable Lean-Away Lateral Raise", "4.5 kg (10 lb) × ? (×2)"], ["DB Skull Crusher", "20.4 kg (45 lb) × 7, 20.4 kg (45 lb) × 5 (×2)"], ["Barbell Curl", "11.3 kg (25 lb) × 7, 13.6 kg (30 lb) × 7 (×2)"], ["Machine Leg Press Calf Raise", "31.8 kg (70 lb) × 10, 49.9 kg (110 lb) × 10 (×2)"]]}, {"date": "2026-10-05", "title": "Remy workout 863 · deload", "items": [["Barbell Front Squat", "100 kg (220 lb) × 5 (×2)"], ["Smith Machine Behind the Neck Press", "43.1 kg (95 lb) × 5 (×2)"], ["DB Chest Supported Upper Back Row", "20.4 kg (45 lb) × 7 (×2)"], ["Machine Lying Prone Hamstring Curl", "40.8 kg (90 lb) × 7 (×2)"], ["DB Preacher Curl", "13.6 kg (30 lb) × 5 (×2)"], ["Strict Dip", "BW × 5 (×2)"]]}, {"date": "2026-10-08", "title": "Remy workout 864 · bench + split squat", "items": [["Barbell Bench Press", "102.1 kg (225 lb) × 5 (×2)"], ["Front Foot Elevated Barbell Split Squat", "52.2 kg (115 lb) × 7 (×2)"]]}, {"date": "2026-10-12", "title": "Remy workout 867 · FB1 back squat 3RM (done Mon 10/12)", "items": [["Barbell Back Squat", "142.88 kg (315 lb) × 3 @9 (Marchon history 11/23; was 142.9 kg)"], ["Weighted Push Up", "20.4 kg (45 lb) × 10 (×3)"], ["Cable Seated Row", "36.3 kg (80 lb) × 10, 40.8 kg (90 lb) × 12 (×2)"]]}];

  function renderHistory() {
    const items = ALL_DAYS.map(d => {
      const log = state.logs[d.id];
      const prog = sessionProgress(d.id);
      return { d, log, prog };
    }).filter(x => x.log && (x.prog.done > 0 || x.log.notes || x.log.savedAt));

    let html = `<div class="card"><h2>History</h2><p class="muted" style="margin:0">Logged days · Phase 6 Weeks 1–3</p></div><div class="card" style="padding:0">`;
    if (!items.length) {
      html += `<div class="history-item"><span class="muted">No sessions logged yet</span></div>`;
    } else {
      items.forEach(({ d, log, prog }) => {
        const when = log.savedAt ? formatTime(log.savedAt) : 'in progress';
        const highlight = historyDualSummary(d.id, log);
        html += `<div class="history-item">
          <div>
            <div style="font-weight:700">Wk${d.week} ${d.dow} ${d.short} · ${escapeHtml(d.title)}</div>
            <div class="muted">${prog.done}/${prog.total} sets · ${when}${log.modality ? ' · ' + log.modality : ''}</div>
            ${highlight ? `<div class="pace" style="font-size:12px;margin-top:4px">${escapeHtml(highlight)}</div>` : ''}
          </div>
          <button type="button" class="chip sm" data-goto="${d.id}">Open</button>
        </div>`;
      });
    }
    html += `</div>`;
    html += `<div class="card"><h2>Pre-Phase 6 lifts</h2><p class="muted" style="margin:0">Completed sets from Remy's Training Log · read-only</p></div><div class="card pre6" style="padding:0">`
      + PRE_PHASE6_SETS.map(sx => `<div class="history-item"><div>
          <div style="font-weight:700">${escapeHtml(sx.date.slice(5).replace('-', '/'))} · ${escapeHtml(sx.title)}</div>
          ${sx.items.map(it => `<div class="muted" style="font-size:12px;margin-top:2px"><strong>${escapeHtml(it[0])}:</strong> ${escapeHtml(it[1])}</div>`).join('')}
        </div></div>`).join('') + `</div>`;
    const wis = activeWeighins();
    html += `<div class="card"><h2>Weigh-ins</h2>${wis.length ? '' : '<p class="muted" style="margin:0">None yet — log one on Today.</p>'}</div>`;
    if (wis.length) {
      html += `<div class="card" style="padding:0">` + wis.map(w => `<div class="history-item">
          <div><div style="font-weight:700">${escapeHtml(String(w.weightLb))} lb <span class="muted" style="font-weight:400">· ${Math.round(w.weightLb / 2.20462 * 10) / 10} kg</span></div>
          <div class="muted">${escapeHtml(formatTime(w.measuredAt))}</div></div>
          <button type="button" class="chip sm" data-del-weigh="${escapeAttr(w.id)}" aria-label="Delete weigh-in">Delete</button>
        </div>`).join('') + `</div>`;
    }
    root.innerHTML = html;
    root.querySelectorAll('[data-del-weigh]').forEach(btn => {
      btn.addEventListener('click', () => {
        const w = (state.weighins || []).find(x => x.id === btn.getAttribute('data-del-weigh'));
        if (!w || !confirm('Delete weigh-in ' + w.weightLb + ' lb?')) return;
        w.deleted = true;
        saveState();
        render();
      });
    });
    root.querySelectorAll('[data-goto]').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedSessionId = btn.getAttribute('data-goto');
        selectedWeek = (dayFor(selectedSessionId) || {}).week || selectedWeek;
        view = 'today';
        setActiveTab('today');
        render();
      });
    });
  }

  function cloudCardHtml() {
    const S = window.HTSync;
    if (!S || !S.configured) {
      return `<div class="card" id="cloud-card"><h2>Cloud sync</h2>
        <p class="muted" style="margin:0">Local-only mode — nothing leaves this phone. To back up and sync to Supabase, add <code>SUPABASE_URL</code> and the anon key to <code>config.js</code> (see README).</p></div>`;
    }
    const st = S.status;
    if (S.signedIn) {
      return `<div class="card" id="cloud-card"><h2>Cloud sync</h2>
        <p class="muted" style="margin:0 0 10px">Signed in as <strong>${escapeHtml(st.email || '')}</strong> · ${escapeHtml(st.state)}${st.pending ? ' · ' + st.pending + ' queued' : ''}${st.lastSyncAt ? ' · last sync ' + escapeHtml(formatTime(st.lastSyncAt)) : ''}</p>
        ${st.error && st.state === 'error' ? `<p class="muted" style="margin:0 0 10px;color:var(--warn)">Last error: ${escapeHtml(st.error)} — will retry automatically.</p>` : ''}
        <div class="stack"><button type="button" class="btn primary" id="btn-sync-now">Sync now</button>
        <button type="button" class="btn ghost" id="btn-signout">Sign out (keeps data on phone)</button></div></div>`;
    }
    return `<div class="card" id="cloud-card"><h2>Cloud sync</h2>
      <p class="muted" style="margin:0 0 10px">Optional. Logging works without signing in; sign in to back up to Supabase. We email you a one-time code${st.pending ? ' · ' + st.pending + ' changes waiting on this phone' : ''}.</p>
      <div class="stack">
        <input type="email" id="auth-email" placeholder="you@example.com" autocomplete="email" inputmode="email" autocapitalize="off" value="${escapeAttr(localStorage.getItem('hybrid-tracker-auth-email') || '')}" />
        <button type="button" class="btn primary" id="btn-send-code">Email me a sign-in code</button>
        <div id="code-step" class="${localStorage.getItem('hybrid-tracker-auth-email') ? '' : 'hidden'} stack">
          <input type="text" id="auth-code" placeholder="6-digit code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" />
          <button type="button" class="btn primary" id="btn-verify">Verify code &amp; sign in</button>
          <p class="muted" style="margin:0;font-size:12px">On iPhone, type the code here rather than tapping the email link — links open in Safari, which can't sign in the home-screen app.</p>
        </div>
      </div></div>`;
  }

  function bindCloudCard() {
    const S = window.HTSync;
    if (!S || !S.configured) return;
    const again = () => { if (view === 'more') renderMore(); };
    const syncNow = document.getElementById('btn-sync-now');
    if (syncNow) syncNow.addEventListener('click', async () => { await S.pull(); S.kick(0); toast('Syncing…'); });
    const so = document.getElementById('btn-signout');
    if (so) so.addEventListener('click', async () => { try { await S.signOut(); toast('Signed out — logs stay on this phone'); } catch (e) { toast('Sign-out failed'); } again(); });
    const send = document.getElementById('btn-send-code');
    if (send) send.addEventListener('click', async () => {
      const email = document.getElementById('auth-email').value.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast('Enter your email'); return; }
      if (navigator.onLine === false) { toast('Offline — try again when connected'); return; }
      send.disabled = true; send.textContent = 'Sending…';
      try {
        await S.sendCode(email);
        localStorage.setItem('hybrid-tracker-auth-email', email);
        document.getElementById('code-step').classList.remove('hidden');
        toast('Code sent — check your email');
        const c = document.getElementById('auth-code'); if (c) c.focus();
      } catch (e) { toast('Could not send: ' + String(e.message || e).slice(0, 80)); }
      send.disabled = false; send.textContent = 'Email me a sign-in code';
    });
    const verify = document.getElementById('btn-verify');
    if (verify) verify.addEventListener('click', async () => {
      const email = document.getElementById('auth-email').value.trim();
      const code = document.getElementById('auth-code').value.replace(/\s+/g, '');
      if (!code) { toast('Enter the code from the email'); return; }
      verify.disabled = true; verify.textContent = 'Verifying…';
      try { await S.verifyCode(email, code); toast('Signed in — syncing'); setTimeout(again, 300); }
      catch (e) { toast('Code rejected: ' + String(e.message || e).slice(0, 80)); verify.disabled = false; verify.textContent = 'Verify code & sign in'; }
    });
  }

  function renderMore() {
    root.innerHTML = cloudCardHtml() + `<div class="card">
      <h2>Data</h2>
      <p class="muted">Every tap is saved on this phone first (IndexedDB, plus a localStorage copy) and works offline. <span id="persist-status"></span> Export a backup before clearing browser data.</p>
      <div class="stack">
        <button type="button" class="btn primary" id="btn-export">Export JSON</button>
        <label class="btn file-btn">Import JSON<input type="file" id="import-file" accept="application/json,.json" /></label>
        <button type="button" class="btn danger" id="btn-reset">Reset all data on this phone</button>
      </div>
    </div>
    <div class="card">
      <h2>Distance units</h2>
      <p class="muted" style="margin:0">Enter run distance in <strong>km</strong> (watch default). The app always shows km, pace/km, miles, and pace/mi together when distance (+ time) is logged.</p>
    </div>
    <div class="card">
      <h2>Install on iPhone</h2>
      <p class="muted" style="margin:0">Safari → Share → <strong>Add to Home Screen</strong>. Open it from the home-screen icon so logs stay in the app's own storage.</p>
    </div>
    <div class="card">
      <h2>About</h2>
      <p class="muted" style="margin:0">Hybrid Phase 6 Weeks 1–3 (Oct 11–Nov 1, 2026) · Coach Patrick James · Offline-first PWA · v${APP_VERSION}</p>
    </div>`;

    bindCloudCard();
    const ps = document.getElementById('persist-status');
    if (ps && navigator.storage && navigator.storage.persisted) {
      navigator.storage.persisted().then(p => { ps.textContent = p ? 'Persistent storage: on.' : 'Persistent storage: not granted yet (installing to the home screen helps).'; }).catch(() => {});
    }
    document.getElementById('btn-export').addEventListener('click', exportJson);
    document.getElementById('import-file').addEventListener('change', importJson);
    document.getElementById('btn-reset').addEventListener('click', () => {
      if (confirm('Erase all logged workouts on this device? (Cloud copies, if any, are not deleted.)')) {
        state = defaultState();
        saveState();
        selectedSessionId = DEFAULT_SESSION_FOR_TODAY;
        toast('Data reset');
        render();
      }
    });
  }

  function exportJson() {
    refreshKpisFromLogs();
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'hybrid-tracker',
      version: 2,
      appVersion: APP_VERSION,
      state,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `hybrid-tracker-${REAL_TODAY}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast('Exported');
  }

  function importJson(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        const incoming = data.state || data;
        if (!incoming.logs) throw new Error('Invalid file');
        state = Object.assign(defaultState(), incoming);
        if (!Array.isArray(state.weighins)) state.weighins = [];
        stampMissingTimestamps();
        saveState();
        toast('Imported');
        render();
      } catch (err) {
        toast('Import failed');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  // —— Timer ——
  const timerModal = document.getElementById('timer-modal');
  const timerDisplay = document.getElementById('timer-display');
  const timerStatus = document.getElementById('timer-status');
  let timerMode = 'tt';
  let timerInterval = null;
  let timerRemaining = 600;
  let timerRunning = false;
  let tempoPhase = 'work'; // work | rest
  let tempoSet = 1;
  let checkpointFired = false;

  function openTimer(mode) {
    timerMode = mode || 'tt';
    document.querySelectorAll('.timer-modes .chip').forEach(c => {
      c.classList.toggle('active', c.getAttribute('data-tmode') === timerMode);
    });
    document.getElementById('tempo-config').classList.toggle('hidden', timerMode !== 'tempo');
    document.getElementById('custom-config').classList.toggle('hidden', timerMode !== 'custom');
    resetTimer();
    timerModal.classList.remove('hidden');
  }

  function closeTimer() {
    timerModal.classList.add('hidden');
  }

  function resetTimer() {
    stopTimerTick();
    timerRunning = false;
    checkpointFired = false;
    tempoPhase = 'work';
    tempoSet = 1;
    timerDisplay.classList.remove('alert', 'done');
    document.getElementById('timer-start').textContent = 'Start';
    if (timerMode === 'tt') {
      timerRemaining = 600;
      timerStatus.textContent = 'Ready · checkpoint alert at 5:00 (1.0 km)';
    } else if (timerMode === 'tempo') {
      const w = Math.max(1, parseInt(document.getElementById('tempo-work').value, 10) || 6);
      timerRemaining = w * 60;
      timerStatus.textContent = `Set 1 · WORK ${w}:00`;
    } else {
      const m = Math.max(0, parseInt(document.getElementById('custom-min').value, 10) || 0);
      const s = Math.max(0, parseInt(document.getElementById('custom-sec').value, 10) || 0);
      timerRemaining = m * 60 + s;
      timerStatus.textContent = 'Ready';
    }
    paintTimer();
  }

  function paintTimer() {
    const m = Math.floor(timerRemaining / 60);
    const s = timerRemaining % 60;
    timerDisplay.textContent = `${m}:${String(s).padStart(2, '0')}`;
  }

  function stopTimerTick() {
    if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
  }

  function beep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.connect(g); g.connect(ctx.destination);
      o.frequency.value = 880;
      g.gain.value = 0.08;
      o.start();
      setTimeout(() => { o.stop(); ctx.close(); }, 180);
    } catch (_) {}
    if (navigator.vibrate) navigator.vibrate([80, 40, 80]);
  }

  function tick() {
    if (timerRemaining > 0) timerRemaining--;
    paintTimer();

    if (timerMode === 'tt' && !checkpointFired && timerRemaining === 300) {
      checkpointFired = true;
      timerDisplay.classList.add('alert');
      timerStatus.textContent = 'CHECKPOINT · ~1.0 km / 0.62 mi? Stay on pace.';
      beep();
      setTimeout(() => timerDisplay.classList.remove('alert'), 2000);
    }

    if (timerRemaining <= 0) {
      if (timerMode === 'tempo') {
        beep();
        const work = Math.max(1, parseInt(document.getElementById('tempo-work').value, 10) || 6);
        const rest = Math.max(1, parseInt(document.getElementById('tempo-rest').value, 10) || 2);
        const sets = Math.max(1, parseInt(document.getElementById('tempo-sets').value, 10) || 4);
        if (tempoPhase === 'work') {
          tempoPhase = 'rest';
          timerRemaining = rest * 60;
          timerStatus.textContent = `Set ${tempoSet} · REST ${rest}:00`;
          timerDisplay.classList.add('alert');
          setTimeout(() => timerDisplay.classList.remove('alert'), 1200);
        } else {
          tempoSet++;
          if (tempoSet > sets) {
            finishTimer('Tempo complete');
            return;
          }
          tempoPhase = 'work';
          timerRemaining = work * 60;
          timerStatus.textContent = `Set ${tempoSet} · WORK ${work}:00`;
        }
        paintTimer();
      } else {
        finishTimer(timerMode === 'tt' ? 'TT DONE · log your distance!' : 'Timer done');
      }
    }
  }

  function finishTimer(msg) {
    stopTimerTick();
    timerRunning = false;
    timerDisplay.classList.add('done');
    timerStatus.textContent = msg;
    document.getElementById('timer-start').textContent = 'Start';
    beep();
    toast(msg);
  }

  function toggleTimer() {
    if (timerRunning) {
      stopTimerTick();
      timerRunning = false;
      document.getElementById('timer-start').textContent = 'Resume';
      timerStatus.textContent = 'Paused';
    } else {
      if (timerRemaining <= 0) resetTimer();
      timerRunning = true;
      document.getElementById('timer-start').textContent = 'Pause';
      timerInterval = setInterval(tick, 1000);
    }
  }

  document.getElementById('btn-timer').addEventListener('click', () => openTimer(timerMode));
  document.getElementById('timer-close').addEventListener('click', closeTimer);
  document.getElementById('timer-start').addEventListener('click', toggleTimer);
  document.getElementById('timer-reset').addEventListener('click', resetTimer);
  document.querySelectorAll('.timer-modes .chip').forEach(chip => {
    chip.addEventListener('click', () => {
      timerMode = chip.getAttribute('data-tmode');
      document.querySelectorAll('.timer-modes .chip').forEach(c => c.classList.toggle('active', c === chip));
      document.getElementById('tempo-config').classList.toggle('hidden', timerMode !== 'tempo');
      document.getElementById('custom-config').classList.toggle('hidden', timerMode !== 'custom');
      resetTimer();
    });
  });
  timerModal.addEventListener('click', (e) => { if (e.target === timerModal) closeTimer(); });

  // —— Tabs ——
  function setActiveTab(name) {
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.getAttribute('data-view') === name));
  }
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      view = tab.getAttribute('data-view');
      setActiveTab(view);
      render();
      window.scrollTo(0, 0);
    });
  });

  // —— Helpers ——
  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function escapeAttr(s) { return escapeHtml(s).replace(/'/g, '&#39;'); }
  function formatDateLabel(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  }
  function formatTime(iso) {
    try {
      return new Date(iso).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' PT';
    } catch (_) { return iso; }
  }

  // —— Service worker: offline + reliable updates ——
  function showUpdateBanner() {
    if (document.getElementById('update-banner')) return;
    const b = document.createElement('button');
    b.id = 'update-banner'; b.type = 'button'; b.className = 'update-banner';
    b.textContent = 'New version ready — tap to reload (your logs are saved)';
    b.addEventListener('click', () => location.reload());
    document.body.appendChild(b);
  }
  if ('serviceWorker' in navigator) {
    const bootAt = Date.now();
    const hadController = !!navigator.serviceWorker.controller;
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return; // first install: nothing to refresh
      const typing = document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName);
      if (Date.now() - bootAt < 10000 && !typing) { reloading = true; location.reload(); }
      else showUpdateBanner();
    });
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    }).catch(() => {});
  }

  // —— Boot ——
  if (BOOT && BOOT.migrated) state.migratedAt = state.migratedAt || new Date().toISOString();
  // Known weigh-ins reported to the coach (fasted AM). Seeded once by stable id; skipped if
  // that id exists (incl. deleted) or a weigh-in is already logged on the same LA date.
  const SEED_WEIGHINS = [
    // From Remy's Training Log export (imported 2026-10-30). Time of day not logged; only 9/27 stated fasted.
    { id: 'seed-wi-2026-09-25', measuredAt: '2026-09-25T12:00:00-07:00', weightLb: 240.0, notes: "Remy's log" },
    { id: 'seed-wi-2026-09-27', measuredAt: '2026-09-27T12:00:00-07:00', weightLb: 240.9, notes: "Fasted · Remy's log" },
    { id: 'seed-wi-2026-10-02', measuredAt: '2026-10-02T12:00:00-07:00', weightLb: 240.9, notes: "Remy's log" },
    { id: 'seed-wi-2026-10-05', measuredAt: '2026-10-05T12:00:00-07:00', weightLb: 240.5, notes: "Remy's log" },
    { id: 'seed-wi-2026-10-07', measuredAt: '2026-10-07T12:00:00-07:00', weightLb: 243.4, notes: "Remy's log" },
    { id: 'seed-wi-2026-10-10', measuredAt: '2026-10-10T12:00:00-07:00', weightLb: 245.0, notes: "Remy's log" },
    { id: 'seed-wi-2026-10-12', measuredAt: '2026-10-12T12:00:00-07:00', weightLb: 242.8, notes: "Remy's log" },
    { id: 'seed-wi-2026-10-16', measuredAt: '2026-10-16T06:30:00-07:00', weightLb: 240.1 },
    { id: 'seed-wi-2026-10-17', measuredAt: '2026-10-17T06:30:00-07:00', weightLb: 240.9 },
    { id: 'seed-wi-2026-10-18', measuredAt: '2026-10-18T06:30:00-07:00', weightLb: 243.0 },
    { id: 'seed-wi-2026-10-29', measuredAt: '2026-10-29T06:30:00-07:00', weightLb: 241.8, notes: 'Fasted' },
    { id: 'seed-wi-2026-10-30', measuredAt: '2026-10-30T06:30:00-07:00', weightLb: 242.8, notes: 'Fasted' },
    { id: 'seed-wi-2026-10-31', measuredAt: '2026-10-31T06:30:00-07:00', weightLb: 243.8, notes: 'Fasted · weekend (Fri–Sun readings run high)' },
    { id: 'seed-wi-2026-11-01', measuredAt: '2026-11-01T06:30:00-08:00', weightLb: 243.1, notes: 'Approximate (~243.1, exact number not certain) · assumed AM · weekend (Fri–Sun readings run high)' },
    { id: 'seed-wi-2026-11-08', measuredAt: '2026-11-08T18:30:00-08:00', weightLb: 243.3, notes: 'EVENING (~6:30 PM PT) · day he flew home from Mexico · NOT fasted morning · off-protocol (keep out of AM trend)' },
    { id: 'seed-wi-2026-11-15', measuredAt: '2026-11-15T16:15:00-08:00', weightLb: 239.8, notes: 'POST-RUN (after the 3:16 PM PT outdoor tempo; run ended ~4:09 PM; exact clock not reported) · dehydrated · NOT fasted morning · off-protocol (keep out of AM trend)' },
    { id: 'seed-wi-2026-11-16', measuredAt: '2026-11-16T06:30:00-08:00', weightLb: 244.2, notes: 'Fasted AM · first protocol morning reading since 11/1 (~243.1) · counts toward AM trend' },
    { id: 'seed-wi-2026-11-22', measuredAt: '2026-11-22T10:00:00-08:00', weightLb: 239.4, notes: 'AM · home after AZ trip (UA 2449 landed ~9:12 AM PT) · late dinner + pre-sleep hydration so AM weights include residual food/water · counts toward AM trend · use 7-day trend, not single readings · −4.8 lb vs 11/16 AM 244.2 (part likely water after a hectic travel week)' },
    { id: 'seed-wi-2026-11-25', measuredAt: '2026-11-25T07:00:00-08:00', weightLb: 241.2, notes: 'AM · 7:00 AM PT · +1.8 lb vs Sun 11/22 AM 239.4 · 7-day AM average 240.3 from 2 readings (11/22, 11/25) · counts toward AM trend' },
    { id: 'seed-wi-2026-11-29', measuredAt: '2026-11-29T08:00:00-08:00', weightLb: 243.7, notes: 'AM · +2.5 lb vs Wed 11/25 AM 241.2 · 7-day AM average 242.45 from 2 readings (11/25, 11/29) · 11/22 239.4 is outside the 11/23–11/29 window · counts toward AM trend' },
  ];
  function seedWeighins() {
    const laDate = iso => { try { return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }); } catch (e) { return String(iso).slice(0, 10); } };
    const list = state.weighins || (state.weighins = []);
    let added = 0;
    SEED_WEIGHINS.forEach(sw => {
      if (list.some(w => w.id === sw.id)) return;
      if (list.some(w => !w.deleted && laDate(w.measuredAt) === laDate(sw.measuredAt))) return;
      list.push({ id: sw.id, measuredAt: sw.measuredAt, weightLb: sw.weightLb, notes: sw.notes || 'Fasted', deleted: false, updatedAt: Date.parse(sw.measuredAt) });
      added++;
    });
    return added;
  }
  const stamped = seedWeighins() + stampMissingTimestamps();
  collectRows().forEach(r => rowSigs.set(r.key, r.sig));
  if (stamped || (BOOT && BOOT.source !== 'idb')) {
    // persist migration stamps (no outbox: the sign-in backfill pushes everything)
    if (window.HTStore) window.HTStore.commit(state, []).catch(() => {});
  }
  if (window.HTStore) window.HTStore.requestPersist();
  if (window.HTSync) {
    window.HTSync.init({
      onStatus: (st) => { syncStatus = st; paintSyncMarks(); },
      onPull: mergeRemote,
      onSignedIn: backfill,
    });
  }
  const pill = document.getElementById('sync-pill');
  if (pill) pill.addEventListener('click', () => { view = 'more'; setActiveTab('more'); render(); window.scrollTo(0, 0); });
  window.__HT = {
    get state() { return state; }, boot: BOOT, version: APP_VERSION,
    open(sid) { selectedSessionId = sid; selectedWeek = (dayFor(sid) || {}).week || selectedWeek; view = 'today'; setActiveTab('today'); render(); },
  };
  if (BOOT && BOOT.migrated) setTimeout(() => toast('Logs moved to on-phone database ✓'), 400);
  render();
  } // end start()

  function go(boot) {
    try { start(boot); } catch (e) {
      console.error(e);
      const r = document.getElementById('view-root');
      if (r) r.innerHTML = '<div class="card"><h2>Startup error</h2><p class="muted">' + String((e && e.message) || e).replace(/</g, '&lt;') + '</p></div>';
    }
  }
  if (window.HTStore) window.HTStore.init().then(go, () => go(null));
  else go(null);
})();
