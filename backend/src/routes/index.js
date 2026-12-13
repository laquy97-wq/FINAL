// Danh sách mọi nhóm route. Thêm tính năng mới: tạo file trong routes/ rồi thêm vào đây.
import auth from './auth.js';
import profile from './profile.js';
import follows from './follows.js';
import settings from './settings.js';
import posts from './posts.js';
import reactions from './reactions.js';
import places from './places.js';
import comments from './comments.js';
import moderation from './moderation.js';
import messages from './messages.js';
import notifications from './notifications.js';
import push from './push.js';
import health from './health.js';

export default [auth, profile, follows, settings, posts, reactions, places, comments, moderation, messages, notifications, push, health];
