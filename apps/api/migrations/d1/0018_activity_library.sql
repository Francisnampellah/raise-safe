-- Activity library: plans pick an activity from here and the model only adapts the wording.
-- One row per activity per language. Text is the stored wording; if a language has no row the English one is used
-- and the model writes the plan in the parent's language.
CREATE TABLE activities (
  key TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'en',
  -- calm | empathy | curiosity | independence | connection | confidence | listening
  aim TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  age_min INTEGER NOT NULL,
  age_max INTEGER NOT NULL,
  duration_minutes INTEGER NOT NULL,
  -- Plain words, or empty when nothing is needed.
  materials TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (key, language)
);
CREATE INDEX idx_activities_aim_age ON activities(aim, age_min, age_max);

-- Which library activity a plan used, and its aim, so the plan can show "Aim: practising calm".
ALTER TABLE plans ADD COLUMN activity_key TEXT;
ALTER TABLE plans ADD COLUMN aim TEXT;

-- Starter set. Everything here needs no bought materials. Source is marked so it can be reviewed against the
-- reference books before launch; replace or extend rows freely.
INSERT INTO activities (key, language, aim, title, description, age_min, age_max, duration_minutes, materials, source) VALUES
('calm-bubble-breaths', 'en', 'calm', 'Bubble breaths', 'Pretend to blow a big bubble together: breathe in slowly through the nose, then blow out slowly through pursed lips as the bubble grows. Do it five times, then ask how their body feels.', 2, 5, 5, '', 'Raise Safe starter set, to be reviewed'),
('calm-feelings-weather', 'en', 'calm', 'Feelings weather', 'Ask your child what weather their feelings are today: sunny, cloudy, stormy. Listen without fixing, then ask what might help the storm pass, such as a hug, water or quiet time.', 4, 8, 10, '', 'Raise Safe starter set, to be reviewed'),
('calm-cool-down-corner', 'en', 'calm', 'Make a calm corner', 'Choose a quiet spot together and let your child decorate it with cloth, a cushion or drawings. Agree it is a place to rest when feelings are big, never a punishment.', 4, 9, 15, 'a cloth or cushion, paper if you have it', 'Raise Safe starter set, to be reviewed'),
('calm-five-senses', 'en', 'calm', 'Five senses pause', 'When things feel rushed, stop together and name five things you can see, four you can feel, three you can hear, two you can smell and one you can taste. Slow, quiet voices.', 7, 13, 5, '', 'Raise Safe starter set, to be reviewed'),
('calm-walk-and-reset', 'en', 'calm', 'Walk and reset', 'Offer a short walk after a stressful day, with no questions. Let them talk or stay quiet. Say only that you are glad to walk with them.', 12, 17, 15, '', 'Raise Safe starter set, to be reviewed'),
('empathy-feeling-faces', 'en', 'empathy', 'Guess the face', 'Take turns making a face for a feeling (happy, sad, cross, scared) and guessing it. Then ask: when might someone feel like that? What would help them?', 3, 6, 10, '', 'Raise Safe starter set, to be reviewed'),
('empathy-story-feelings', 'en', 'empathy', 'Story feelings', 'While telling or remembering a story, pause and ask how a character feels and why. Then ask whether they ever felt the same.', 4, 8, 10, '', 'Raise Safe starter set, to be reviewed'),
('empathy-kind-act', 'en', 'empathy', 'One kind thing', 'Together, choose one small kind thing to do for a neighbour, grandparent or sibling today, such as sharing fruit or drawing a card. Afterwards ask how it felt for both of you.', 5, 11, 15, 'optional: paper', 'Raise Safe starter set, to be reviewed'),
('empathy-other-side', 'en', 'empathy', 'The other side', 'Pick a small disagreement from this week. Ask your child to tell it from the other person view, and share how you saw it too. No blame, only understanding.', 9, 15, 10, '', 'Raise Safe starter set, to be reviewed'),
('curiosity-nature-hunt', 'en', 'curiosity', 'Nature hunt', 'Go outside and find three leaves, stones or seeds that look different. Ask what they notice, how they feel to touch and what they wonder about them.', 3, 8, 15, '', 'Raise Safe starter set, to be reviewed'),
('curiosity-why-game', 'en', 'curiosity', 'Wonder questions', 'Take turns asking one I wonder question about something you see, like why the moon changes. Guess answers together before anyone says the real one.', 5, 10, 10, '', 'Raise Safe starter set, to be reviewed'),
('curiosity-build-it', 'en', 'curiosity', 'Build it from nothing', 'Give your child a few household or found items, such as sticks, boxes or cloth, and ask them to build something. Ask about it with curiosity, not corrections.', 4, 10, 15, 'sticks, boxes or cloth', 'Raise Safe starter set, to be reviewed'),
('curiosity-ask-an-elder', 'en', 'curiosity', 'Ask an elder', 'Help your child ask a grandparent or neighbour about a job, a game or a story from when they were young. Listen together and talk about it afterwards.', 8, 14, 20, '', 'Raise Safe starter set, to be reviewed'),
('independence-helper-job', 'en', 'independence', 'Own job today', 'Give your child one real job to do on their own today, like setting the cups, sweeping a corner or watering plants. Show once, then step back and thank the effort, not the result.', 3, 7, 10, '', 'Raise Safe starter set, to be reviewed'),
('independence-two-choices', 'en', 'independence', 'Two choices', 'Offer two choices you are happy with for something small, such as which shirt or which chore first. Let them decide and follow their choice, even if it is slow.', 2, 6, 5, '', 'Raise Safe starter set, to be reviewed'),
('independence-plan-the-afternoon', 'en', 'independence', 'Plan the afternoon', 'Ask your child to plan the next part of the day: what first, what second. Help only when they ask. Afterwards, talk about what worked.', 7, 12, 15, '', 'Raise Safe starter set, to be reviewed'),
('independence-own-it', 'en', 'independence', 'Own a decision', 'Let your teenager make one decision that is theirs this week, such as how to use an hour. Ask what they plan and what they will do if it does not work. Then step back.', 12, 17, 10, '', 'Raise Safe starter set, to be reviewed'),
('connection-special-time', 'en', 'connection', 'Ten minutes, their choice', 'Give ten minutes of full attention, no phone and no teaching. Let your child choose what to do and just follow along, describing what you see.', 2, 9, 10, '', 'Raise Safe starter set, to be reviewed'),
('connection-roses-and-thorns', 'en', 'connection', 'Best and hardest', 'At the end of the day, each of you shares the best part and the hardest part of the day. Listen first and add your own honestly.', 5, 14, 10, '', 'Raise Safe starter set, to be reviewed'),
('connection-shared-task', 'en', 'connection', 'Side by side', 'Do a chore or a small project together, like cooking or mending, where you work side by side. Talk about anything, or nothing. Teenagers often open up when you are doing something together.', 10, 17, 20, '', 'Raise Safe starter set, to be reviewed'),
('confidence-effort-notice', 'en', 'confidence', 'Notice the effort', 'Today, point out three specific things your child tried or kept trying, in plain words: I saw you try again when it fell. Skip general praise.', 3, 10, 5, '', 'Raise Safe starter set, to be reviewed'),
('confidence-teach-me', 'en', 'confidence', 'Teach me', 'Ask your child to teach you something they can do, like a game, a song or a skill. Be a keen learner and ask questions.', 5, 12, 15, '', 'Raise Safe starter set, to be reviewed'),
('confidence-strengths-list', 'en', 'confidence', 'Three strengths', 'Together, name three things they are good at or have improved at. Write or draw them somewhere they will see. Add one more next week.', 7, 15, 10, 'paper if you have it', 'Raise Safe starter set, to be reviewed'),
('listening-echo-game', 'en', 'listening', 'Echo game', 'Take turns saying one sentence and having the other repeat it back before answering. Then try it with a real topic, such as something they enjoyed today.', 6, 12, 10, '', 'Raise Safe starter set, to be reviewed'),
('listening-follow-the-leader', 'en', 'listening', 'Listen and do', 'Give your toddler or child a few simple instructions in a row and let them do them, then swap roles and follow theirs. Keep it playful and praise good listening.', 2, 6, 10, '', 'Raise Safe starter set, to be reviewed'),
('listening-no-fixing', 'en', 'listening', 'Listen without fixing', 'Ask your teenager one open question about their day and listen for five minutes without advice, questions or correction. End with, thanks for telling me.', 12, 17, 10, '', 'Raise Safe starter set, to be reviewed');
