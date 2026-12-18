export type Mode = "demo" | "live";

export interface Session {
  userId: string;
  email: string | null;
}

export interface Profile {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  is_demo: boolean;
}

export interface ReminderPref {
  on: boolean;
  time: string; // HH:MM local
}

export type ReminderKey = "morning" | "workout" | "reading" | "unfinished" | "journal" | "milestones";

export interface NotificationPrefs {
  reminders?: Partial<Record<ReminderKey, ReminderPref>>;
}

export interface Settings {
  user_id: string;
  timezone: string;
  birthdate: string | null;
  start_weight: number | null;
  fitness_goals: string | null;
  protein_target: number;
  water_target_oz: number;
  sleep_target: number;
  pages_target: number;
  creatine_enabled: boolean;
  notification_prefs: NotificationPrefs;
  active_group_id: string | null;
  onboarded: boolean;
  /** Which photos the before/after slider uses. */
  slider?: SliderPrefs | null;
}

export type Pose = "relaxed" | "flexed";
/** before/after: photo ids (after = null means "my latest"); pose limits the photos used. */
export interface SliderPrefs {
  pose?: Pose | null;
  before?: string | null;
  after?: string | null;
}

export type LifestyleKey = "creatine" | "sleep" | "bed" | "no_social";

export interface Group {
  id: string;
  name: string;
  avatar_url: string | null;
  invite_code: string;
  admin_id: string;
  start_date: string;
  rush_dates: string[];
  disabled_tasks: LifestyleKey[];
  /** Standard tasks this squad doesn't track. */
  skip_tasks?: string[];
  /** Side squad: goals can change any time; members count from the day they join. */
  flex?: boolean;
  chirp_code: string;
  chirps_enabled: boolean;
  created_at: string;
}

/** A roast from a friend outside the challenge, posted through the squad's chirp link. */
export interface SplitExercise {
  name: string;
  sets: number;
  /** e.g. "6-8" or "AMRAP" */
  reps: string;
}

export interface SplitDay {
  name: string;
  focus: string;
  /** empty = rest / recovery day */
  exercises: SplitExercise[];
}

export interface Split {
  user_id: string;
  name: string;
  goal: string;
  days: SplitDay[];
  started_on: string;
  updated_at: string;
}

export type SplitInput = Pick<Split, "name" | "goal" | "days" | "started_on">;

export interface Chirp {
  id: string;
  group_id: string;
  target_id: string | null;
  author_name: string;
  body: string;
  created_at: string;
}

export interface ChirpPreview {
  name: string;
  avatar_url: string | null;
  enabled: boolean;
  members: { id: string; display_name: string; avatar_url: string | null }[];
  chirps: { id: string; author_name: string; body: string; target_name: string | null; created_at: string }[];
}

export interface GroupPreview {
  id: string;
  name: string;
  avatar_url: string | null;
  start_date: string;
  member_count: number;
}

export interface Task {
  id: string;
  group_id: string;
  label: string;
  sort: number;
}

export interface Challenge {
  id: string;
  user_id: string;
  group_id: string | null;
  start_date: string;
  end_date: string;
  /** Tasks this person chose not to track. Empty = the full challenge. */
  skip_tasks?: string[];
}

export interface Member {
  user_id: string;
  role: "admin" | "member";
  joined_at: string;
  profile: Profile;
  start_date: string | null;
  /** Tasks this member left out of their plan (empty = full challenge). */
  skip_tasks?: string[];
}

export interface DailyLog {
  user_id: string;
  log_date: string;
  diet_ok: boolean;
  water_oz: number;
  pages_read: number;
  /** Minutes of focused studying or work. */
  study_min: number;
  /** JO tally for the day. Not part of the score; the squad can see it. */
  jo_count: number;
  /** Side squads: rate your eating today, 1–5. */
  nutrition_rating?: number | null;
  /** Level Up: went to bed (the night before) and woke up, "HH:MM". */
  bedtime?: string | null;
  wake_time?: string | null;
  /** when lift + cardio + work were all done (crown timing), written by the server */
  trio_done_at?: string | null;
  trio_local_sec?: number | null;
  sleep_hours: number | null;
  creatine: boolean;
  bed_made: boolean;
  no_social_am: boolean;
  /** No alcohol (except rush pass), smoking or nicotine. */
  clean_ok: boolean;
  /** Proof photos (storage paths in progress-photos), e.g. { bed, reading }. */
  proofs: Record<string, string>;
  weight: number | null;
  custom: Record<string, boolean>;
  status: "normal" | "excused";
  excuse_note: string | null;
  // server-managed
  rush_used: boolean;
  protein_g: number;
  workout_count: number;
  workout_minutes: number;
  has_photo: boolean;
  has_journal: boolean;
  tasks_done: number;
  tasks_total: number;
  completion: number;
  core_complete: boolean;
  updated_at: string;
}

export type LogPatch = Partial<
  Pick<
    DailyLog,
    | "diet_ok"
    | "water_oz"
    | "pages_read"
    | "study_min"
    | "jo_count"
    | "nutrition_rating"
    | "bedtime"
    | "wake_time"
    | "sleep_hours"
    | "creatine"
    | "bed_made"
    | "no_social_am"
    | "clean_ok"
    | "proofs"
    | "weight"
    | "custom"
    | "status"
    | "excuse_note"
  >
>;

export const WORKOUT_TYPES = [
  "lifting",
  "cardio",
  "running",
  "walking",
  "hockey",
  "surfing",
  "cycling",
  "yoga",
  "calisthenics",
  "mobility",
  "swimming",
  "sports",
  "other",
] as const;
export type WorkoutType = (typeof WORKOUT_TYPES)[number];

export interface Exercise {
  name: string;
  sets: number;
  reps: number;
  weight: number; // lb; 0 = bodyweight
}

export interface Workout {
  id: string;
  user_id: string;
  log_date: string;
  type: WorkoutType;
  duration_min: number;
  outdoor: boolean;
  started_at: string;
  modified: boolean;
  notes: string | null;
  photo_path: string | null;
  exercises: Exercise[];
  created_at: string;
}

export type WorkoutInput = Pick<Workout, "log_date" | "type" | "duration_min" | "outdoor" | "started_at" | "modified"> & {
  notes?: string | null;
  photo_path?: string | null;
  exercises?: Exercise[];
};

export interface NutritionEntry {
  id: string;
  log_date: string;
  label: string;
  protein_g: number;
  created_at: string;
}


export interface Photo {
  id: string;
  user_id: string;
  log_date: string;
  storage_path: string;
  shared: boolean;
  pose?: Pose | null;
  created_at: string;
}

export interface Journal {
  log_date: string;
  prompts: Record<string, string>;
  body: string;
  discipline: number | null;
}

export interface RushPass {
  id: string;
  rush_date: string;
  used_at: string;
}

export const REACTIONS = ["🔥", "💪", "👏", "🙌", "💯"] as const;
export type Reaction = (typeof REACTIONS)[number];

export type PostKind = "text" | "workout" | "day_complete" | "achievement" | "meal" | "motivation" | "milestone" | "photo";

export interface Post {
  id: string;
  group_id: string;
  user_id: string;
  kind: PostKind;
  body: string;
  media_path: string | null;
  photo_path: string | null; // storage path of a shared progress photo
  meta: Record<string, unknown>;
  created_at: string;
  author: Profile;
  reactions: { emoji: Reaction; user_id: string }[];
  comment_count: number;
}

export interface PostInput {
  group_id: string;
  kind: PostKind;
  body: string;
  media_path?: string | null;
  photo_id?: string | null;
  meta?: Record<string, unknown>;
}

export interface Comment {
  id: string;
  post_id: string;
  user_id: string;
  body: string;
  created_at: string;
  author: Profile;
}

/** A day's crown: first to finish lift + cardio + 1 hr of work, by each person's own local clock. */
export interface Crown {
  log_date: string;
  user_id: string;
  /** seconds after the winner's local midnight when they finished */
  local_sec: number;
  /** false while someone in a later timezone could still beat it */
  final: boolean;
}

/** A weekly wheel spin: the week's top crown holder spins and hands the extra to `target_id` for `applies_on`. */
export interface CrownSpin {
  group_id: string;
  week: number;
  user_id: string;
  perk: string;
  /** null until the spinner picks someone */
  target_id: string | null;
  applies_on: string | null;
}

export interface PointRow {
  user_id: string;
  log_date: string;
  lift: number;
  cardio: number;
  work: number;
  reading: number;
  bed: number;
  nutrition: number;
  sleep: number;
  total: number;
}

export interface DayStat {
  user_id: string;
  log_date: string;
  completion: number;
  core_complete: boolean;
  excused: boolean;
  workouts: number;
  workout_minutes: number;
  pages: number;
  /** JO tally for the day (visible to the squad) */
  jo: number;
}

export interface AppNotification {
  id: string;
  kind: string;
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  created_at: string;
}

export interface MeBundle {
  profile: Profile;
  settings: Settings;
  challenge: Challenge | null;
  /** The squad you're viewing (Squad, Feed, crowns). */
  group: Group | null;
  /** Squad tasks of the squad you're viewing. */
  tasks: Task[];
  /** Every squad you're in, for the switcher. */
  groups: Group[];
  /** Custom goals of your other squads (not your home squad), to check off on Today. */
  extraTasks: Task[];
  /** Your home squad: the one your challenge belongs to. Its rules score your day. */
  home: { group: Group | null; tasks: Task[] };
}

export interface SquadLite {
  id: string;
  name: string;
  avatar_url: string | null;
}

export interface CreateGroupInput {
  name: string;
  start_date: string;
  rush_dates?: string[];
  disabled_tasks?: LifestyleKey[];
  my_start?: string | null;
}

export interface Api {
  mode: Mode;
  // auth
  getSession(): Promise<Session | null>;
  signUp(email: string, password: string, displayName: string): Promise<{ needsConfirmation: boolean }>;
  signIn(email: string, password: string): Promise<void>;
  resetPassword(email: string): Promise<void>;
  signOut(): Promise<void>;
  // me
  getMe(): Promise<MeBundle>;
  updateProfile(patch: Partial<Pick<Profile, "username" | "display_name" | "avatar_url">>): Promise<void>;
  usernameAvailable(name: string): Promise<boolean>;
  updateSettings(patch: Partial<Omit<Settings, "user_id">>): Promise<void>;
  updateChallengeStart(date: string): Promise<void>;
  /** Switch which squad you're looking at. */
  setActiveGroup(groupId: string): Promise<void>;
  /** Pick which tasks you track. Locked once your challenge has started. */
  updatePlan(skip: string[]): Promise<void>;
  uploadAvatar(file: Blob): Promise<string>;
  // groups
  createGroup(input: CreateGroupInput): Promise<Group>;
  previewGroup(code: string): Promise<GroupPreview | null>;
  joinGroup(code: string, myStart?: string | null): Promise<string>;
  updateGroup(id: string, patch: Partial<Pick<Group, "name" | "avatar_url" | "start_date" | "rush_dates" | "disabled_tasks" | "skip_tasks" | "chirps_enabled">>): Promise<void>;
  uploadGroupAvatar(groupId: string, file: Blob): Promise<string>;
  regenerateInvite(groupId: string): Promise<string>;
  getMembers(groupId: string): Promise<Member[]>;
  removeMember(groupId: string, userId: string): Promise<void>;
  transferAdmin(groupId: string, userId: string): Promise<void>;
  leaveGroup(groupId: string): Promise<void>;
  addTask(groupId: string, label: string): Promise<void>;
  deleteTask(id: string): Promise<void>;
  groupDayStats(groupId: string): Promise<DayStat[]>;
  /** Points leaderboard rows for a side squad (from the day each member joined). */
  groupPoints(groupId: string): Promise<PointRow[]>;
  getCrowns(groupId: string): Promise<Crown[]>;
  getSpins(groupId: string): Promise<CrownSpin[]>;
  /** Wheel extras handed to me for a day, from any squad. */
  getMySpins(date: string): Promise<CrownSpin[]>;
  /** Spin the weekly wheel for `week` (server checks you have the most crowns). */
  spinCrownWheel(week: number): Promise<string>;
  /** Hand your spin to a squad member. Returns the day it lands on. */
  giveCrownPerk(week: number, targetId: string): Promise<string>;
  // daily
  getLog(date: string): Promise<DailyLog | null>;
  getLogs(from: string, to: string): Promise<DailyLog[]>;
  saveLog(date: string, patch: LogPatch): Promise<DailyLog>;
  getWorkouts(from: string, to: string): Promise<Workout[]>;
  addWorkout(input: WorkoutInput): Promise<Workout>;
  deleteWorkout(id: string): Promise<void>;
  getNutrition(date: string): Promise<NutritionEntry[]>;
  addNutrition(date: string, label: string, protein: number): Promise<void>;
  deleteNutrition(id: string): Promise<void>;
  getJournal(date: string): Promise<Journal | null>;
  saveJournal(entry: Journal): Promise<void>;
  // photos & media
  listPhotos(): Promise<Photo[]>;
  uploadPhoto(date: string, file: Blob): Promise<Photo>;
  deletePhoto(photo: Photo): Promise<void>;
  setPhotoShared(id: string, shared: boolean): Promise<void>;
  setPhotoPose(id: string, pose: Pose | null): Promise<void>;
  photoUrls(paths: string[]): Promise<Record<string, string>>;
  uploadMedia(file: Blob): Promise<string>;
  mediaUrls(paths: string[]): Promise<Record<string, string>>;
  // rush
  getRushPasses(): Promise<RushPass[]>;
  useRushPass(date: string): Promise<void>;
  // social
  /** Newest first. Pass `before` (a created_at) to page back through older posts. */
  getFeed(groupId: string, before?: string | null, limit?: number): Promise<Post[]>;
  createPost(input: PostInput): Promise<void>;
  deletePost(id: string): Promise<void>;
  setReaction(postId: string, emoji: Reaction, on: boolean): Promise<void>;
  getComments(postId: string): Promise<Comment[]>;
  addComment(postId: string, body: string): Promise<void>;
  deleteComment(id: string): Promise<void>;

  /** Uploads a checklist proof photo (private) and returns its storage path. */
  uploadProof(date: string, key: string, file: Blob): Promise<string>;
  getSplit(): Promise<Split | null>;
  saveSplit(split: SplitInput): Promise<Split>;
  deleteSplit(): Promise<void>;

  getChirps(groupId: string, before?: string | null, limit?: number): Promise<Chirp[]>;
  deleteChirp(id: string): Promise<void>;
  /** Public: works without an account. */
  chirpPreview(code: string): Promise<ChirpPreview | null>;
  /** Public: works without an account. */
  postChirp(code: string, name: string, body: string, targetId: string | null): Promise<void>;
  regenerateChirpCode(groupId: string): Promise<string>;
  // notifications
  getNotifications(): Promise<AppNotification[]>;
  markNotificationsRead(): Promise<void>;
  savePushSubscription(sub: PushSubscriptionJSON): Promise<void>;
  // account
  exportData(): Promise<unknown>;
  deleteAccount(): Promise<void>;
}
