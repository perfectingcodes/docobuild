/* DOCO Trainers MOCK-UP: sample trainers, saved draft (this browser only) and shared helpers. No server calls. */
(function () {
  'use strict';
  var KEY = 'doco_trainer_mock', UNLOCK = 'doco_trainer_unlocked', DONE = 'doco_trainer_done';
  var PRODUCTS = {
    sport: { name: 'Sports Energy', flavor: 'Strawberry + mint', fact: '80 mg caffeine + L-theanine', price: 34.95, color: '#d63a30', img: 'assets/home/art-sport-poster.webp', box: 'assets/pouch-sport.webp' },
    multi: { name: 'Multivitamin', flavor: 'Cranberry', fact: 'Ten nutrients in one strip', price: 34.95, color: '#ef8120', img: 'assets/home/art-multi-poster.webp', box: 'assets/pouch-multi.webp' },
    calm: { name: 'Calm + Stress', flavor: 'Lemon', fact: '50 mg L-theanine + 5 botanicals', price: 34.95, color: '#1f82b8', img: 'assets/home/art-calm-poster.webp', box: 'assets/pouch-calm.webp' },
    sleep: { name: 'Sleep', flavor: 'Cranberry', fact: 'Tart cherry, saffron and B6', price: 34.95, color: '#6a4fc4', img: 'assets/home/art-sleep-poster.webp', box: 'assets/pouch-sleep.webp' }
  };
  var THEMES = {
    orange: { name: 'Orange', bg: '#f7941d', fg: '#111111' },
    red: { name: 'Red', bg: '#c8322a', fg: '#ffffff' },
    blue: { name: 'Blue', bg: '#1a6f9e', fg: '#ffffff' },
    purple: { name: 'Purple', bg: '#5d43b5', fg: '#ffffff' },
    black: { name: 'Black', bg: '#111111', fg: '#ffffff' }
  };
  var SPECIALTIES = ['Strength', 'Fat loss', 'Mobility', 'Running', 'HIIT', 'Beginners', 'Over 50', 'Pre and postnatal', 'Yoga', 'Sport performance'];
  var SAMPLES = {
    maya: {
      sample: true, slug: 'maya', name: 'Maya Reyes', headline: 'Strong in three sessions a week.', city: 'Miami, FL', theme: 'orange', photo: 'assets/hero-lifestyle.webp',
      bio: 'I coach busy people who want to lift without living in the gym. Every plan I write fits in three sessions, uses equipment most gyms have, and tells you exactly what to do when you walk in.',
      specialties: ['Strength', 'Beginners', 'HIIT'], instagram: '@maya.sample', code: 'MAYA15',
      course: { title: 'Three Day Strong', blurb: 'A six week strength plan built around three full body sessions. You get the lifts, the sets, and a short video for every movement.', level: 'Beginner', weeks: 6, access: 'paid', price: 79,
        includes: ['Video demo for every lift', 'Printable session sheets', 'Warm-up and cool-down routines', 'Lifetime access'],
        modules: [
          { title: 'Start here', lessons: [{ t: 'How the plan works', m: 4 }, { t: 'What to bring to the gym', m: 3 }, { t: 'Finding your starting weights', m: 7 }] },
          { title: 'Weeks 1 and 2: Learn the lifts', lessons: [{ t: 'Session A: Squat and press', m: 18 }, { t: 'Session B: Hinge and row', m: 17 }, { t: 'Session C: Carry and core', m: 14 }] },
          { title: 'Weeks 3 to 6: Add weight', lessons: [{ t: 'When to go heavier', m: 6 }, { t: 'Session A, level two', m: 20 }, { t: 'Session B, level two', m: 19 }, { t: 'Your week six check-in', m: 8 }] }
        ] },
      picks: { sport: 'In my gym bag for early sessions.', multi: 'My first strip of the day, right after water.' }
    },
    jordan: {
      sample: true, slug: 'jordan', name: 'Jordan Cole', headline: 'Move better. Then move more.', city: 'Austin, TX', theme: 'blue', photo: 'assets/home/art-multi-portrait.webp',
      bio: 'I work with desk workers and weekend athletes on mobility that carries over to real training. Short sessions, no equipment, and a plan you can do on the living room floor.',
      specialties: ['Mobility', 'Yoga', 'Running'], instagram: '@jordan.sample', code: 'JORDAN15',
      course: { title: 'The Fifteen Minute Reset', blurb: 'Four weeks of daily mobility sessions, fifteen minutes each. Follow along on your phone, no equipment needed.', level: 'All levels', weeks: 4, access: 'box', price: 0,
        includes: ['Follow-along sessions', 'A desk break routine', 'Weekly calendar'],
        modules: [
          { title: 'Week 1: Hips', lessons: [{ t: 'Morning hip flow', m: 15 }, { t: 'Desk break routine', m: 5 }, { t: 'Evening hip flow', m: 15 }] },
          { title: 'Week 2: Shoulders', lessons: [{ t: 'Open up the chest', m: 15 }, { t: 'Overhead reach', m: 14 }] },
          { title: 'Weeks 3 and 4: Full body', lessons: [{ t: 'The long flow', m: 18 }, { t: 'Build your own fifteen', m: 9 }] }
        ] },
      picks: { calm: 'Lives in my desk drawer.', sleep: 'Part of how I wind down at night.' }
    },
    ray: {
      sample: true, slug: 'ray', name: 'Ray Alvarez', headline: 'Fit at fifty, and then some.', city: 'San Diego, CA', theme: 'red', photo: 'assets/lifestyle-desk.webp',
      bio: 'I started coaching at fifty two. My clients are over forty five, want to stay strong, and would rather train smart than train sore.',
      specialties: ['Over 50', 'Strength', 'Mobility'], instagram: '@ray.sample', code: 'RAY15',
      course: { title: 'Strong After Fifty', blurb: 'A free two week starter. Four short strength sessions with options for every level, so you can see how I coach.', level: 'Beginner', weeks: 2, access: 'free', price: 0,
        includes: ['Four guided sessions', 'Easier and harder options', 'Balance work'],
        modules: [
          { title: 'Week 1', lessons: [{ t: 'Welcome and setup', m: 5 }, { t: 'Session one: Sit, stand, push', m: 16 }, { t: 'Session two: Pull and carry', m: 16 }] },
          { title: 'Week 2', lessons: [{ t: 'Session three: Add a set', m: 18 }, { t: 'Session four: Put it together', m: 20 }] }
        ] },
      picks: { sport: 'Goes in my shirt pocket on training days.', multi: 'One strip, no pills to count out.' }
    }
  };
  var BLANK = {
    slug: 'me', name: '', headline: '', city: '', theme: 'orange', photo: '', bio: '', specialties: [], instagram: '', code: '', published: false,
    course: { title: '', blurb: '', level: 'Beginner', weeks: 4, access: 'paid', price: 49, includes: ['Video for every session'],
      modules: [{ title: 'Start here', lessons: [{ t: 'Welcome', m: 3 }, { t: 'How to use this course', m: 5 }] }, { title: 'Week 1', lessons: [{ t: 'Session one', m: 20 }, { t: 'Session two', m: 20 }] }] },
    picks: { sport: '' }
  };
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function read(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  window.DocoTrainers = {
    KEY: KEY, PRODUCTS: PRODUCTS, THEMES: THEMES, SPECIALTIES: SPECIALTIES, SAMPLES: SAMPLES,
    clone: clone,
    esc: function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); },
    money: function (n) { n = Number(n) || 0; return '$' + (n % 1 ? n.toFixed(2) : n.toLocaleString('en-US')); },
    photo: function (p) { return /^(assets\/|data:image\/)/.test(p || '') ? p : ''; },
    initials: function (n) { return (n || 'You').trim().split(/\s+/).map(function (w) { return w[0]; }).slice(0, 2).join('').toUpperCase(); },
    slugify: function (n) { return (n || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'your-name'; },
    draft: function () { var d = read(KEY, null); return d && d.course ? d : clone(BLANK); },
    blank: function () { return clone(BLANK); },
    save: function (d) { return write(KEY, d); },
    get: function (slug) { return SAMPLES[slug] ? clone(SAMPLES[slug]) : this.draft(); },
    lessons: function (c) { return c.modules.reduce(function (a, m) { return a.concat(m.lessons); }, []); },
    minutes: function (c) { return this.lessons(c).reduce(function (a, l) { return a + (Number(l.m) || 0); }, 0); },
    accessLabel: function (c) { return c.access === 'free' ? 'Free' : c.access === 'box' ? 'Free with any DOCO box' : this.money(c.price); },
    unlocked: function (slug) { return !!read(UNLOCK, {})[slug]; },
    setUnlocked: function (slug, v) { var u = read(UNLOCK, {}); if (v) u[slug] = 1; else delete u[slug]; write(UNLOCK, u); },
    done: function (slug) { return read(DONE, {})[slug] || []; },
    setDone: function (slug, list) { var d = read(DONE, {}); d[slug] = list; write(DONE, d); }
  };
}());
