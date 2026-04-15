const express = require('express');
const cors = require('cors');
require('dotenv').config();
const { GoogleGenerativeAI } = require('@google/generative-ai');
const mongoose = require('mongoose');

const app = express();

const normalizeOrigin = value => (value || '').trim().replace(/\/$/, '');

const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wildcardToRegex = pattern => {
  const escaped = escapeRegex(pattern).replace(/\\\*/g, '.*');
  return new RegExp(`^${escaped}$`);
};

const configuredOrigins = (process.env.FRONTEND_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map(normalizeOrigin)
  .filter(Boolean);

const allowedOrigins = configuredOrigins.filter(origin => !origin.includes('*'));
const allowedOriginRegexes = configuredOrigins
  .filter(origin => origin.includes('*'))
  .map(wildcardToRegex);

const isAllowedOrigin = requestOrigin =>
  allowedOrigins.includes(requestOrigin) ||
  allowedOriginRegexes.some(regex => regex.test(requestOrigin));

app.use(
  cors({
    origin(origin, callback) {
      const requestOrigin = normalizeOrigin(origin);
      if (!requestOrigin || isAllowedOrigin(requestOrigin)) {
        callback(null, true);
        return;
      }
      callback(new Error('Origin khong duoc phep boi CORS.'));
    }
  })
);
app.use(express.json());

const createInMemoryRateLimiter = ({ windowMs, maxRequests }) => {
  const buckets = new Map();

  return (req, res, next) => {
    const now = Date.now();
    const key = `${req.ip || 'unknown'}:${req.path}`;
    const current = buckets.get(key);

    if (!current || now > current.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (current.count >= maxRequests) {
      return res.status(429).json({ message: 'Bạn thao tác quá nhanh, vui lòng thử lại sau.' });
    }

    current.count += 1;
    next();
  };
};

const lifeSkillRateLimiter = createInMemoryRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 120
});
const UNASSIGNED_CLASS_NAME = 'Chưa phân lớp';

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    password: {
      type: String,
      required: true
    },
    role: {
      type: String,
      enum: ['admin', 'user'],
      default: 'user'
    },
    status: {
      type: String,
      enum: ['active', 'suspended', 'banned'],
      default: 'active'
    },
    violationCount: {
      type: Number,
      default: 0
    },
    lastViolationAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

const User = mongoose.model('User', userSchema);

const normalizeRole = value => (value === 'admin' ? 'admin' : 'user');
const allowedStatuses = new Set(['active', 'suspended', 'banned']);
const getEffectiveStatus = user => user?.status || 'active';
const getEffectiveViolationCount = user => (user?.role === 'admin' ? 0 : user?.violationCount || 0);

const videoLinkSchema = new mongoose.Schema(
  {
    category: {
      type: String,
      required: true,
      trim: true
    },
    url: {
      type: String,
      required: true,
      trim: true,
      unique: true
    },
    addedBy: {
      type: String,
      required: true,
      trim: true
    }
  },
  {
    timestamps: true
  }
);

const VideoLink = mongoose.model('VideoLink', videoLinkSchema);

const moderationReportSchema = new mongoose.Schema(
  {
    targetType: {
      type: String,
      enum: ['post', 'comment'],
      required: true
    },
    targetId: {
      type: String,
      required: true,
      trim: true
    },
    targetAuthor: {
      type: String,
      trim: true,
      default: ''
    },
    content: {
      type: String,
      required: true,
      trim: true
    },
    reporter: {
      type: String,
      required: true,
      trim: true
    },
    decision: {
      type: String,
      enum: ['keep', 'delete'],
      required: true
    },
    reason: {
      type: String,
      trim: true,
      default: ''
    },
    confidence: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true
  }
);

const ModerationReport = mongoose.model('ModerationReport', moderationReportSchema);

const forumPostSchema = new mongoose.Schema(
  {
    author: {
      type: String,
      required: true,
      trim: true
    },
    category: {
      type: String,
      required: true,
      trim: true
    },
    title: {
      type: String,
      required: true,
      trim: true
    },
    content: {
      type: String,
      required: true,
      trim: true
    },
    isDeleted: {
      type: Boolean,
      default: false
    },
    deletedAt: {
      type: Date,
      default: null
    },
    deletedBy: {
      type: String,
      default: null
    },
    deletionReason: {
      type: String,
      default: null
    }
  },
  {
    timestamps: true
  }
);

const forumCommentSchema = new mongoose.Schema(
  {
    postId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ForumPost',
      required: true,
      index: true
    },
    author: {
      type: String,
      required: true,
      trim: true
    },
    text: {
      type: String,
      required: true,
      trim: true
    },
    isDeleted: {
      type: Boolean,
      default: false
    },
    deletedAt: {
      type: Date,
      default: null
    },
    deletedBy: {
      type: String,
      default: null
    },
    deletionReason: {
      type: String,
      default: null
    }
  },
  {
    timestamps: true
  }
);

const ForumPost = mongoose.model('ForumPost', forumPostSchema);
const ForumComment = mongoose.model('ForumComment', forumCommentSchema);

const lifeSkillStudentSchema = new mongoose.Schema(
  {
    studentCode: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    fullName: {
      type: String,
      required: true,
      trim: true
    },
    className: {
      type: String,
      required: true,
      trim: true
    },
    gradeLevel: {
      type: String,
      required: true,
      trim: true
    },
    psychologyTraits: {
      type: String,
      default: '',
      trim: true
    },
    strengths: {
      type: [String],
      default: []
    },
    weaknesses: {
      type: [String],
      default: []
    },
    trainingGoals: {
      type: [String],
      default: []
    },
    socialSkills: {
      type: [String],
      default: []
    },
    learningSkills: {
      type: [String],
      default: []
    }
  },
  {
    timestamps: true
  }
);

const lifeSkillAssessmentSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LifeSkillStudent',
      required: true,
      index: true
    },
    phase: {
      type: String,
      enum: ['initial', 'periodic', 'final'],
      required: true
    },
    skillScores: [
      {
        skill: {
          type: String,
          required: true,
          trim: true
        },
        score: {
          type: Number,
          required: true,
          min: 0,
          max: 10
        }
      }
    ],
    summary: {
      type: String,
      default: '',
      trim: true
    },
    recommendedPath: {
      type: String,
      default: '',
      trim: true
    },
    createdBy: {
      type: String,
      required: true,
      trim: true
    }
  },
  {
    timestamps: true
  }
);

const lifeSkillTrainingPlanSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LifeSkillStudent',
      required: true,
      index: true
    },
    month: {
      type: Number,
      required: true,
      min: 1,
      max: 12
    },
    topic: {
      type: String,
      required: true,
      trim: true
    },
    learningContent: {
      type: String,
      default: '',
      trim: true
    },
    practiceContent: {
      type: String,
      default: '',
      trim: true
    },
    evaluationCriteria: {
      type: String,
      default: '',
      trim: true
    },
    createdBy: {
      type: String,
      required: true,
      trim: true
    }
  },
  {
    timestamps: true
  }
);

const lifeSkillGroupActivitySchema = new mongoose.Schema(
  {
    className: {
      type: String,
      required: true,
      trim: true
    },
    topic: {
      type: String,
      required: true,
      trim: true
    },
    exchangePrompt: {
      type: String,
      default: '',
      trim: true
    },
    participationLevel: {
      type: String,
      default: '',
      trim: true
    },
    teacherComment: {
      type: String,
      default: '',
      trim: true
    },
    createdBy: {
      type: String,
      required: true,
      trim: true
    }
  },
  {
    timestamps: true
  }
);

const LifeSkillStudent = mongoose.model('LifeSkillStudent', lifeSkillStudentSchema);
const LifeSkillAssessment = mongoose.model('LifeSkillAssessment', lifeSkillAssessmentSchema);
const LifeSkillTrainingPlan = mongoose.model('LifeSkillTrainingPlan', lifeSkillTrainingPlanSchema);
const LifeSkillGroupActivity = mongoose.model('LifeSkillGroupActivity', lifeSkillGroupActivitySchema);

const defaultCategoryVideos = {
  'Võ thuật': [
    'https://www.youtube.com/embed/5_9Q52gE1yI',
    'https://www.youtube.com/embed/2X0p7k1G_L8'
  ],
  'Giao tiếp': [
    'https://www.youtube.com/embed/HAnw168huqA',
    'https://www.youtube.com/embed/t6zicFwR8jU'
  ],
  'Quản lý thời gian': ['https://www.youtube.com/embed/iONDebHX9qk'],
  'Tài chính': ['https://www.youtube.com/embed/4j2emwRkeEE'],
  'Tư duy': ['https://www.youtube.com/embed/fD1512_XJEw']
};

const isValidYouTubeUrl = value => {
  if (!value || typeof value !== 'string') {
    return false;
  }

  const trimmed = value.trim();
  const patterns = [
    /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{6,}$/,
    /^https:\/\/youtu\.be\/[A-Za-z0-9_-]{6,}$/,
    /^https:\/\/www\.youtube\.com\/embed\/[A-Za-z0-9_-]{6,}$/
  ];

  return patterns.some(pattern => pattern.test(trimmed));
};

const toEmbedUrl = inputUrl => {
  const trimmed = inputUrl.trim();
  if (trimmed.includes('/embed/')) {
    return trimmed;
  }

  if (trimmed.includes('youtu.be/')) {
    const videoId = trimmed.split('youtu.be/')[1].split(/[?&]/)[0];
    return `https://www.youtube.com/embed/${videoId}`;
  }

  const url = new URL(trimmed);
  const videoId = url.searchParams.get('v');
  return `https://www.youtube.com/embed/${videoId}`;
};

const evaluateModeration = async text => {
  if (!process.env.GEMINI_API_KEY) {
    return {
      decision: 'keep',
      reason: 'Chua cau hinh GEMINI_API_KEY.',
      confidence: 0
    };
  }

  const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });
  const prompt = `Bạn là bộ lọc kiểm duyệt tiếng Việt cho diễn đàn.\n` +
    `Hãy đọc nội dung và trả về JSON duy nhất theo đúng schema sau:\n` +
    `{\"decision\":\"keep|delete\",\"reason\":\"...\",\"confidence\":0-1}.\n` +
    `Quy tắc:\n` +
    `- decision=delete nếu có chửi bậy, công kích thô tục, xúc phạm nặng, kích động thù ghét.\n` +
    `- decision=keep nếu nội dung bình thường hoặc góp ý lịch sự.\n` +
    `- reason ngắn gọn dưới 120 ký tự.\n` +
    `Nội dung cần kiểm duyệt: ${text}`;

  const result = await model.generateContent({
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json'
    }
  });

  const raw = result.response.text();
  let parsed;

  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      decision: 'keep',
      reason: 'Khong phan tich duoc ket qua AI.',
      confidence: 0
    };
  }

  const decision = parsed?.decision === 'delete' ? 'delete' : 'keep';
  const reason = typeof parsed?.reason === 'string' ? parsed.reason.slice(0, 120) : '';
  const numericConfidence = Number(parsed?.confidence);
  const confidence = Number.isFinite(numericConfidence)
    ? Math.max(0, Math.min(1, numericConfidence))
    : 0;

  return { decision, reason, confidence };
};

const seedDefaultVideoLinks = async () => {
  const hasAny = await VideoLink.exists({});
  if (hasAny) {
    return;
  }

  const seedPayload = [];
  for (const [category, urls] of Object.entries(defaultCategoryVideos)) {
    for (const url of urls) {
      seedPayload.push({
        category,
        url,
        addedBy: process.env.ADMIN_USERNAME || 'admin'
      });
    }
  }

  if (seedPayload.length) {
    await VideoLink.insertMany(seedPayload);
  }
};

const defaultForumPosts = [
  {
    author: 'Hải Đăng',
    category: 'Tài chính',
    title: 'Cách quản lý chi tiêu cho sinh viên năm nhất?',
    content: 'Tháng nào mình cũng nhẵn túi, xin cao nhân chỉ giáo...'
  },
  {
    author: 'Minh Anh',
    category: 'Giao tiếp',
    title: 'Làm sao để bớt run khi thuyết trình?',
    content: 'Mỗi lần lên bục là tim mình đập loạn nhịp...'
  }
];

const seedDefaultForumPosts = async () => {
  const hasAny = await ForumPost.exists({});
  if (hasAny) {
    return;
  }

  await ForumPost.insertMany(defaultForumPosts);
};

const requireActiveUser = async (req, res, next) => {
  try {
    const username = req.header('x-user');
    if (!username) {
      return res.status(401).json({ message: 'Cần đăng nhập để thực hiện thao tác này.' });
    }

    const user = await User.findOne({ username: username.trim() }).lean();
    if (!user) {
      return res.status(401).json({ message: 'Người dùng không tồn tại.' });
    }

    if (getEffectiveStatus(user) !== 'active') {
      return res.status(403).json({ message: 'Tài khoản không ở trạng thái active.' });
    }

    req.currentUser = user;
    next();
  } catch (error) {
    console.error('Loi xac thuc user:', error);
    res.status(500).json({ message: 'Lỗi hệ thống khi xác thực user.' });
  }
};

const requireAdmin = async (req, res, next) => {
  try {
    const adminUsername = req.header('x-admin-user');
    if (!adminUsername) {
      return res.status(403).json({ message: 'Bạn không có quyền quản trị.' });
    }

    const admin = await User.findOne({ username: adminUsername }).lean();

    if (!admin || admin.role !== 'admin') {
      return res.status(403).json({ message: 'Bạn không có quyền quản trị.' });
    }

    next();
  } catch (error) {
    console.error('Loi xac thuc admin:', error);
    res.status(500).json({ message: 'Loi he thong khi kiem tra quyen.' });
  }
};

const normalizeArrayField = value => {
  if (Array.isArray(value)) {
    return value
      .map(item => String(item || '').trim())
      .filter(Boolean);
  }

  return String(value || '')
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);
};

const toLifeSkillStudentPayload = body => ({
  studentCode: String(body.studentCode || '').trim(),
  fullName: String(body.fullName || '').trim(),
  className: String(body.className || '').trim(),
  gradeLevel: String(body.gradeLevel || '').trim(),
  psychologyTraits: String(body.psychologyTraits || '').trim(),
  strengths: normalizeArrayField(body.strengths),
  weaknesses: normalizeArrayField(body.weaknesses),
  trainingGoals: normalizeArrayField(body.trainingGoals),
  socialSkills: normalizeArrayField(body.socialSkills),
  learningSkills: normalizeArrayField(body.learningSkills)
});

const toFixedNumber = (value, precision = 2) => Number((Number(value) || 0).toFixed(precision));

const connectDatabase = async () => {
  const mongoUri = process.env.MONGODB_URI;

  if (!mongoUri) {
    throw new Error('MONGODB_URI chua duoc cau hinh trong file .env');
  }

  await mongoose.connect(mongoUri);
  console.log('Da ket noi MongoDB thanh cong.');
};

const ensureAdminUser = async () => {
  const adminUsername = process.env.ADMIN_USERNAME || 'admin';
  const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';

  const existingAdmin = await User.findOne({ username: adminUsername });
  if (existingAdmin) {
    let shouldSave = false;

    if (existingAdmin.role !== 'admin') {
      existingAdmin.role = 'admin';
      shouldSave = true;
    }

    if (existingAdmin.status !== 'active') {
      existingAdmin.status = 'active';
      shouldSave = true;
    }

    if ((existingAdmin.violationCount || 0) !== 0) {
      existingAdmin.violationCount = 0;
      shouldSave = true;
    }

    if (existingAdmin.lastViolationAt) {
      existingAdmin.lastViolationAt = null;
      shouldSave = true;
    }

    if (shouldSave) {
      await existingAdmin.save();
    }
    return;
  }

  await User.create({
    username: adminUsername,
    password: adminPassword,
    role: 'admin'
  });
  console.log('Da tao tai khoan admin mac dinh.');
};

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'z-mate-api' });
});

// 1. API ĐĂNG KÝ
app.post('/api/register', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ message: 'Thiếu tên đăng nhập hoặc mật khẩu.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: 'Mật khẩu cần từ 6 ký tự trở lên.' });
    }

    const normalizedUsername = username.trim();
    const userExists = await User.findOne({ username: normalizedUsername });

    if (userExists) {
      return res.status(400).json({ message: 'Tài khoản đã tồn tại rồi cậu ơi!' });
    }

    await User.create({ username: normalizedUsername, password, role: 'user' });
    res.json({ message: 'Đăng ký thành công mỹ mãn!' });
  } catch (error) {
    console.error('Loi dang ky:', error);
    res.status(500).json({ message: 'Lỗi hệ thống khi đăng ký.' });
  }
});

// 2. API ĐĂNG NHẬP
app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ message: 'Thiếu tên đăng nhập hoặc mật khẩu.' });
    }

    const user = await User.findOne({ username: username.trim(), password }).lean();

    if (!user) {
      return res.status(401).json({ message: 'Sai tên hoặc mật khẩu rồi, kiểm tra lại nhé!' });
    }

    const userStatus = getEffectiveStatus(user);

    if (userStatus !== 'active') {
      return res.status(403).json({
        message: `Tai khoan dang o trang thai ${userStatus}. Vui long lien he admin.`
      });
    }

    res.json({
      message: 'Chào mừng cậu trở lại!',
      username: user.username,
      role: user.role,
      status: userStatus,
      violationCount: getEffectiveViolationCount(user)
    });
  } catch (error) {
    console.error('Loi dang nhap:', error);
    res.status(500).json({ message: 'Lỗi hệ thống khi đăng nhập.' });
  }
});

app.get('/api/lifeskill/students', lifeSkillRateLimiter, requireActiveUser, async (req, res) => {
  try {
    const keyword = String(req.query.keyword || '').trim();
    const filter = {};

    if (keyword) {
      const regex = new RegExp(escapeRegex(keyword), 'i');
      filter.$or = [{ fullName: regex }, { studentCode: regex }, { className: regex }];
    }

    const students = await LifeSkillStudent.find(filter).sort({ className: 1, fullName: 1 }).lean();
    res.json({ students });
  } catch (error) {
    console.error('Loi lay danh sach hoc sinh:', error);
    res.status(500).json({ message: 'Không tải được danh sách học sinh.' });
  }
});

app.post('/api/lifeskill/students', lifeSkillRateLimiter, requireActiveUser, requireAdmin, async (req, res) => {
  try {
    const payload = toLifeSkillStudentPayload(req.body);

    if (!payload.studentCode || !payload.fullName || !payload.className || !payload.gradeLevel) {
      return res.status(400).json({ message: 'Thiếu thông tin bắt buộc của học sinh.' });
    }

    const existed = await LifeSkillStudent.exists({ studentCode: payload.studentCode });
    if (existed) {
      return res.status(409).json({ message: 'Mã học sinh đã tồn tại.' });
    }

    const student = await LifeSkillStudent.create(payload);
    res.status(201).json({ student });
  } catch (error) {
    console.error('Loi tao hoc sinh:', error);
    res.status(500).json({ message: 'Không tạo được hồ sơ học sinh.' });
  }
});

app.patch('/api/lifeskill/students/:id', lifeSkillRateLimiter, requireActiveUser, requireAdmin, async (req, res) => {
  try {
    const payload = toLifeSkillStudentPayload(req.body);

    if (!payload.fullName || !payload.className || !payload.gradeLevel) {
      return res.status(400).json({ message: 'Thiếu thông tin cập nhật học sinh.' });
    }

    const student = await LifeSkillStudent.findById(req.params.id);
    if (!student) {
      return res.status(404).json({ message: 'Không tìm thấy học sinh.' });
    }

    student.fullName = payload.fullName;
    student.className = payload.className;
    student.gradeLevel = payload.gradeLevel;
    student.psychologyTraits = payload.psychologyTraits;
    student.strengths = payload.strengths;
    student.weaknesses = payload.weaknesses;
    student.trainingGoals = payload.trainingGoals;
    student.socialSkills = payload.socialSkills;
    student.learningSkills = payload.learningSkills;
    await student.save();

    res.json({ student });
  } catch (error) {
    console.error('Loi cap nhat hoc sinh:', error);
    res.status(500).json({ message: 'Không cập nhật được hồ sơ học sinh.' });
  }
});

app.get('/api/lifeskill/assessments', lifeSkillRateLimiter, requireActiveUser, async (req, res) => {
  try {
    const studentId = String(req.query.studentId || '').trim();
    if (!studentId) {
      return res.status(400).json({ message: 'Thiếu studentId.' });
    }

    const assessments = await LifeSkillAssessment.find({ studentId }).sort({ createdAt: -1 }).lean();
    res.json({ assessments });
  } catch (error) {
    console.error('Loi lay danh gia:', error);
    res.status(500).json({ message: 'Không tải được dữ liệu đánh giá.' });
  }
});

app.post('/api/lifeskill/assessments', lifeSkillRateLimiter, requireActiveUser, requireAdmin, async (req, res) => {
  try {
    const { studentId, phase, skillScores, summary, recommendedPath } = req.body;
    if (!studentId || !phase || !Array.isArray(skillScores) || !skillScores.length) {
      return res.status(400).json({ message: 'Thiếu dữ liệu để tạo đánh giá.' });
    }

    const student = await LifeSkillStudent.findById(studentId).lean();
    if (!student) {
      return res.status(404).json({ message: 'Không tìm thấy học sinh.' });
    }

    const normalizedSkillScores = skillScores
      .map(item => ({
        skill: String(item?.skill || '').trim(),
        score: Number(item?.score)
      }))
      .filter(item => item.skill && Number.isFinite(item.score) && item.score >= 0 && item.score <= 10);

    if (!normalizedSkillScores.length) {
      return res.status(400).json({ message: 'Điểm kỹ năng không hợp lệ.' });
    }

    const assessment = await LifeSkillAssessment.create({
      studentId,
      phase,
      skillScores: normalizedSkillScores,
      summary: String(summary || '').trim(),
      recommendedPath: String(recommendedPath || '').trim(),
      createdBy: req.currentUser.username
    });

    res.status(201).json({ assessment });
  } catch (error) {
    console.error('Loi tao danh gia:', error);
    res.status(500).json({ message: 'Không tạo được bản đánh giá.' });
  }
});

app.get('/api/lifeskill/training-plans', lifeSkillRateLimiter, requireActiveUser, async (req, res) => {
  try {
    const studentId = String(req.query.studentId || '').trim();
    if (!studentId) {
      return res.status(400).json({ message: 'Thiếu studentId.' });
    }

    const plans = await LifeSkillTrainingPlan.find({ studentId }).sort({ month: 1, createdAt: -1 }).lean();
    res.json({ plans });
  } catch (error) {
    console.error('Loi lay ke hoach dao tao:', error);
    res.status(500).json({ message: 'Không tải được kế hoạch đào tạo.' });
  }
});

app.post('/api/lifeskill/training-plans', lifeSkillRateLimiter, requireActiveUser, requireAdmin, async (req, res) => {
  try {
    const { studentId, month, topic, learningContent, practiceContent, evaluationCriteria } = req.body;
    if (!studentId || !topic) {
      return res.status(400).json({ message: 'Thiếu dữ liệu kế hoạch đào tạo.' });
    }

    const student = await LifeSkillStudent.findById(studentId).lean();
    if (!student) {
      return res.status(404).json({ message: 'Không tìm thấy học sinh.' });
    }

    const normalizedMonth = Number(month);
    if (!Number.isFinite(normalizedMonth) || normalizedMonth < 1 || normalizedMonth > 12) {
      return res.status(400).json({ message: 'Tháng đào tạo không hợp lệ.' });
    }

    const plan = await LifeSkillTrainingPlan.create({
      studentId,
      month: Math.floor(normalizedMonth),
      topic: String(topic).trim(),
      learningContent: String(learningContent || '').trim(),
      practiceContent: String(practiceContent || '').trim(),
      evaluationCriteria: String(evaluationCriteria || '').trim(),
      createdBy: req.currentUser.username
    });

    res.status(201).json({ plan });
  } catch (error) {
    console.error('Loi tao ke hoach dao tao:', error);
    res.status(500).json({ message: 'Không tạo được kế hoạch đào tạo.' });
  }
});

app.get('/api/lifeskill/group-activities', lifeSkillRateLimiter, requireActiveUser, async (req, res) => {
  try {
    const className = String(req.query.className || '').trim();
    const filter = className ? { className } : {};
    const activities = await LifeSkillGroupActivity.find(filter).sort({ createdAt: -1 }).lean();
    res.json({ activities });
  } catch (error) {
    console.error('Loi lay hoat dong nhom:', error);
    res.status(500).json({ message: 'Không tải được hoạt động nhóm.' });
  }
});

app.post('/api/lifeskill/group-activities', lifeSkillRateLimiter, requireActiveUser, requireAdmin, async (req, res) => {
  try {
    const { className, topic, exchangePrompt, participationLevel, teacherComment } = req.body;
    if (!className || !topic) {
      return res.status(400).json({ message: 'Thiếu lớp hoặc chủ đề hoạt động.' });
    }

    const activity = await LifeSkillGroupActivity.create({
      className: String(className).trim(),
      topic: String(topic).trim(),
      exchangePrompt: String(exchangePrompt || '').trim(),
      participationLevel: String(participationLevel || '').trim(),
      teacherComment: String(teacherComment || '').trim(),
      createdBy: req.currentUser.username
    });

    res.status(201).json({ activity });
  } catch (error) {
    console.error('Loi tao hoat dong nhom:', error);
    res.status(500).json({ message: 'Không lưu được hoạt động nhóm.' });
  }
});

app.get('/api/lifeskill/reports', lifeSkillRateLimiter, requireActiveUser, async (req, res) => {
  try {
    const view = String(req.query.view || 'class').trim();
    const [students, assessments] = await Promise.all([
      LifeSkillStudent.find({}).lean(),
      LifeSkillAssessment.find({}).sort({ createdAt: -1 }).lean()
    ]);

    if (view === 'student') {
      const assessmentMap = assessments.reduce((acc, item) => {
        const key = String(item.studentId);
        if (!acc[key]) {
          acc[key] = [];
        }
        acc[key].push(item);
        return acc;
      }, {});

      const report = students.map(student => {
        const rows = assessmentMap[String(student._id)] || [];
        const allScores = rows.flatMap(row => row.skillScores || []).map(row => Number(row.score));
        const avgScore = allScores.length
          ? toFixedNumber(allScores.reduce((sum, score) => sum + score, 0) / allScores.length)
          : 0;
        return {
          studentId: student._id,
          fullName: student.fullName,
          studentCode: student.studentCode,
          className: student.className,
          avgScore,
          latestPhase: rows[0]?.phase || 'N/A'
        };
      });

      return res.json({ report });
    }

    if (view === 'skill') {
      const skillStats = {};
      assessments.forEach(assessment => {
        (assessment.skillScores || []).forEach(item => {
          const skill = String(item.skill || '').trim();
          const score = Number(item.score);
          if (!skill || !Number.isFinite(score)) {
            return;
          }
          if (!skillStats[skill]) {
            skillStats[skill] = { total: 0, count: 0 };
          }
          skillStats[skill].total += score;
          skillStats[skill].count += 1;
        });
      });

      const report = Object.entries(skillStats).map(([skill, stat]) => ({
        skill,
        average: stat.count ? toFixedNumber(stat.total / stat.count) : 0,
        count: stat.count
      }));

      return res.json({ report });
    }

    const studentScores = assessments.reduce((acc, assessment) => {
      const studentId = String(assessment.studentId);
      if (!acc[studentId]) {
        acc[studentId] = [];
      }
      (assessment.skillScores || []).forEach(item => {
        const score = Number(item.score);
        if (Number.isFinite(score)) {
          acc[studentId].push(score);
        }
      });
      return acc;
    }, {});

    const classStats = students.reduce((acc, student) => {
      const classKey = student.className || UNASSIGNED_CLASS_NAME;
      if (!acc[classKey]) {
        acc[classKey] = { students: 0, totalScore: 0, scoreCount: 0 };
      }
      acc[classKey].students += 1;
      const scoreList = studentScores[String(student._id)] || [];
      scoreList.forEach(score => {
        acc[classKey].totalScore += score;
        acc[classKey].scoreCount += 1;
      });
      return acc;
    }, {});

    const report = Object.entries(classStats).map(([className, stat]) => ({
      className,
      students: stat.students,
      average: stat.scoreCount ? toFixedNumber(stat.totalScore / stat.scoreCount) : 0
    }));

    res.json({ report });
  } catch (error) {
    console.error('Loi lay bao cao lifeskill:', error);
    res.status(500).json({ message: 'Không tải được báo cáo.' });
  }
});

app.get('/api/lifeskill/monitoring/:studentId', lifeSkillRateLimiter, requireActiveUser, async (req, res) => {
  try {
    const studentId = String(req.params.studentId || '').trim();
    const student = await LifeSkillStudent.findById(studentId).lean();
    if (!student) {
      return res.status(404).json({ message: 'Không tìm thấy học sinh.' });
    }

    const assessments = await LifeSkillAssessment.find({ studentId }).sort({ createdAt: -1 }).lean();
    const statBySkill = {};

    assessments.forEach(assessment => {
      (assessment.skillScores || []).forEach(item => {
        const skill = String(item.skill || '').trim();
        const score = Number(item.score);
        if (!skill || !Number.isFinite(score)) {
          return;
        }
        if (!statBySkill[skill]) {
          statBySkill[skill] = { total: 0, count: 0 };
        }
        statBySkill[skill].total += score;
        statBySkill[skill].count += 1;
      });
    });

    const averageBySkill = Object.entries(statBySkill).map(([skill, stat]) => ({
      skill,
      average: stat.count ? toFixedNumber(stat.total / stat.count) : 0
    }));

    const recommendedFocus = [...averageBySkill]
      .sort((a, b) => a.average - b.average)
      .slice(0, 3)
      .map(item => item.skill);

    res.json({
      studentId: student._id,
      fullName: student.fullName,
      averageBySkill,
      recommendedFocus
    });
  } catch (error) {
    console.error('Loi lay monitoring hoc sinh:', error);
    res.status(500).json({ message: 'Không tải được dữ liệu theo dõi.' });
  }
});

app.get('/api/forum/posts', async (req, res) => {
  try {
    const search = req.query.search ? String(req.query.search).trim() : '';
    const category = req.query.category ? String(req.query.category).trim() : '';
    const pageRaw = Number(req.query.page);
    const limitRaw = Number(req.query.limit);

    const filter = { isDeleted: false };

    if (category) {
      filter.category = category;
    }

    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ title: regex }, { content: regex }, { category: regex }, { author: regex }];
    }

    const usePaging = Number.isFinite(pageRaw) || Number.isFinite(limitRaw);

    if (!usePaging) {
      const posts = await ForumPost.find(filter).sort({ createdAt: -1 }).lean();
      return res.json({ posts });
    }

    const page = Number.isFinite(pageRaw) && pageRaw > 0 ? Math.floor(pageRaw) : 1;
    const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(Math.floor(limitRaw), 50) : 10;
    const skip = (page - 1) * limit;

    const [posts, totalItems] = await Promise.all([
      ForumPost.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      ForumPost.countDocuments(filter)
    ]);

    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    res.json({
      posts,
      pagination: {
        page,
        limit,
        totalItems,
        totalPages
      }
    });
  } catch (error) {
    console.error('Loi lay forum posts:', error);
    res.status(500).json({ message: 'Không tải được bài viết diễn đàn.' });
  }
});

app.post('/api/forum/posts', requireActiveUser, async (req, res) => {
  try {
    const { title, content, category } = req.body;

    if (!title || !content || !category) {
      return res.status(400).json({ message: 'Thiếu title, content hoặc category.' });
    }

    const created = await ForumPost.create({
      author: req.currentUser.username,
      title: title.trim(),
      content: content.trim(),
      category: category.trim()
    });

    res.status(201).json({ post: created });
  } catch (error) {
    console.error('Loi tao forum post:', error);
    res.status(500).json({ message: 'Không tạo được bài viết.' });
  }
});

app.get('/api/forum/comments', async (req, res) => {
  try {
    const filter = { isDeleted: false };
    if (req.query.postId) {
      filter.postId = req.query.postId;
    }

    const comments = await ForumComment.find(filter).sort({ createdAt: 1 }).lean();
    res.json({ comments });
  } catch (error) {
    console.error('Loi lay forum comments:', error);
    res.status(500).json({ message: 'Không tải được bình luận.' });
  }
});

app.post('/api/forum/comments', requireActiveUser, async (req, res) => {
  try {
    const { postId, text } = req.body;

    if (!postId || !text) {
      return res.status(400).json({ message: 'Thiếu postId hoặc text.' });
    }

    if (!mongoose.Types.ObjectId.isValid(postId)) {
      return res.status(400).json({ message: 'postId không hợp lệ.' });
    }

    const postExists = await ForumPost.exists({ _id: postId });
    if (!postExists) {
      return res.status(404).json({ message: 'Bài viết không tồn tại.' });
    }

    const created = await ForumComment.create({
      postId,
      author: req.currentUser.username,
      text: text.trim()
    });

    res.status(201).json({ comment: created });
  } catch (error) {
    console.error('Loi tao forum comment:', error);
    res.status(500).json({ message: 'Không tạo được bình luận.' });
  }
});

app.get('/api/users', requireAdmin, async (req, res) => {
  try {
    const safeUsers = await User.find(
      {},
      { username: 1, role: 1, status: 1, violationCount: 1, createdAt: 1, updatedAt: 1, _id: 0 }
    )
      .sort({ createdAt: -1 })
      .lean();
    res.json({ users: safeUsers });
  } catch (error) {
    console.error('Loi lay danh sach user:', error);
    res.status(500).json({ message: 'Không tải được danh sách user.' });
  }
});

app.patch('/api/users/role', requireAdmin, async (req, res) => {
  try {
    const { username, role } = req.body;

    if (!username || !role) {
      return res.status(400).json({ message: 'Thiếu username hoặc role.' });
    }

    const user = await User.findOne({ username: username.trim() });
    if (!user) {
      return res.status(404).json({ message: 'Không tìm thấy người dùng.' });
    }

    user.role = normalizeRole(role);
    await user.save();
    res.json({ message: 'Cập nhật vai trò thành công.' });
  } catch (error) {
    console.error('Loi cap nhat role:', error);
    res.status(500).json({ message: 'Không cập nhật được vai trò user.' });
  }
});

app.patch('/api/users/status', requireAdmin, async (req, res) => {
  try {
    const { username, status } = req.body;

    if (!username || !status) {
      return res.status(400).json({ message: 'Thiếu username hoặc status.' });
    }

    if (!allowedStatuses.has(status)) {
      return res.status(400).json({ message: 'Status không hợp lệ.' });
    }

    const user = await User.findOne({ username: username.trim() });
    if (!user) {
      return res.status(404).json({ message: 'Không tìm thấy người dùng.' });
    }

    user.status = status;
    await user.save();
    res.json({ message: 'Cập nhật trạng thái tài khoản thành công.' });
  } catch (error) {
    console.error('Loi cap nhat status:', error);
    res.status(500).json({ message: 'Không cập nhật được trạng thái tài khoản.' });
  }
});

app.delete('/api/users/:username', requireAdmin, async (req, res) => {
  try {
    const username = req.params.username?.trim();
    const adminUsername = req.header('x-admin-user');

    if (!username) {
      return res.status(400).json({ message: 'Thiếu username cần xóa.' });
    }

    if (username === adminUsername) {
      return res.status(400).json({ message: 'Không thể tự xóa tài khoản admin đang đăng nhập.' });
    }

    const deleted = await User.findOneAndDelete({ username });
    if (!deleted) {
      return res.status(404).json({ message: 'Không tìm thấy người dùng.' });
    }

    res.json({ message: `Đã xóa tài khoản ${username}.` });
  } catch (error) {
    console.error('Loi xoa user:', error);
    res.status(500).json({ message: 'Không xóa được tài khoản.' });
  }
});

app.get('/api/videos', async (req, res) => {
  try {
    const videos = await VideoLink.find({}, { category: 1, url: 1, addedBy: 1, createdAt: 1 })
      .sort({ createdAt: -1 })
      .lean();
    res.json({ videos });
  } catch (error) {
    console.error('Loi lay videos:', error);
    res.status(500).json({ message: 'Không tải được danh sách video.' });
  }
});

app.post('/api/videos', requireAdmin, async (req, res) => {
  try {
    const { category, url } = req.body;
    const adminUsername = req.header('x-admin-user');

    if (!category || !url) {
      return res.status(400).json({ message: 'Thiếu category hoặc url.' });
    }

    if (!isValidYouTubeUrl(url)) {
      return res.status(400).json({ message: 'Link YouTube không hợp lệ.' });
    }

    const embedUrl = toEmbedUrl(url);

    const existingVideo = await VideoLink.findOne({ url: embedUrl }).lean();
    if (existingVideo) {
      return res.status(400).json({ message: 'Video đã tồn tại trong hệ thống.' });
    }

    const created = await VideoLink.create({
      category: category.trim(),
      url: embedUrl,
      addedBy: adminUsername || 'admin'
    });

    res.status(201).json({
      message: 'Đã thêm video YouTube thành công.',
      video: {
        _id: created._id,
        category: created.category,
        url: created.url,
        addedBy: created.addedBy,
        createdAt: created.createdAt
      }
    });
  } catch (error) {
    console.error('Loi them video:', error);
    res.status(500).json({ message: 'Không thêm được video.' });
  }
});

app.delete('/api/videos/:id', requireAdmin, async (req, res) => {
  try {
    const deleted = await VideoLink.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: 'Không tìm thấy video để xóa.' });
    }
    res.json({ message: 'Đã xóa video thành công.' });
  } catch (error) {
    console.error('Loi xoa video:', error);
    res.status(500).json({ message: 'Không xóa được video.' });
  }
});

app.delete('/api/forum/posts/:id', requireActiveUser, async (req, res) => {
  try {
    const post = await ForumPost.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ message: 'Không tìm thấy bài viết.' });
    }

    const isOwner = post.author === req.currentUser.username;
    const isAdmin = req.currentUser.role === 'admin';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'Bạn không có quyền xóa bài viết này.' });
    }

    const deletedAt = new Date();
    await ForumComment.updateMany(
      { postId: post._id, isDeleted: false },
      {
        $set: {
          isDeleted: true,
          deletedAt,
          deletedBy: req.currentUser.username,
          deletionReason: 'post_deleted'
        }
      }
    );
    await ForumPost.updateOne(
      { _id: post._id },
      {
        $set: {
          isDeleted: true,
          deletedAt,
          deletedBy: req.currentUser.username,
          deletionReason: 'manual_delete'
        }
      }
    );

    res.json({ message: 'Đã xóa bài viết thành công.' });
  } catch (error) {
    console.error('Loi xoa forum post:', error);
    res.status(500).json({ message: 'Không xóa được bài viết.' });
  }
});

app.delete('/api/forum/comments/:id', requireActiveUser, async (req, res) => {
  try {
    const comment = await ForumComment.findById(req.params.id);
    if (!comment) {
      return res.status(404).json({ message: 'Không tìm thấy bình luận.' });
    }

    const isOwner = comment.author === req.currentUser.username;
    const isAdmin = req.currentUser.role === 'admin';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'Bạn không có quyền xóa bình luận này.' });
    }

    await ForumComment.updateOne(
      { _id: comment._id },
      {
        $set: {
          isDeleted: true,
          deletedAt: new Date(),
          deletedBy: req.currentUser.username,
          deletionReason: 'manual_delete'
        }
      }
    );
    res.json({ message: 'Đã xóa bình luận thành công.' });
  } catch (error) {
    console.error('Loi xoa forum comment:', error);
    res.status(500).json({ message: 'Không xóa được bình luận.' });
  }
});

app.post('/api/moderation/report', async (req, res) => {
  try {
    const { targetType, targetId, targetAuthor, content, reporter } = req.body;

    if (!targetType || !targetId || !content || !reporter) {
      return res.status(400).json({ message: 'Thiếu dữ liệu report.' });
    }

    if (!['post', 'comment'].includes(targetType)) {
      return res.status(400).json({ message: 'targetType không hợp lệ.' });
    }

    const moderation = await evaluateModeration(content.trim());
    const report = await ModerationReport.create({
      targetType,
      targetId: String(targetId),
      targetAuthor: targetAuthor ? String(targetAuthor).trim() : '',
      content: content.trim(),
      reporter: String(reporter).trim(),
      decision: moderation.decision,
      reason: moderation.reason,
      confidence: moderation.confidence
    });

    if (moderation.decision === 'delete') {
      const hasValidObjectId = mongoose.Types.ObjectId.isValid(targetId);
      if (targetType === 'post') {
        if (hasValidObjectId) {
          const deletedAt = new Date();
          await ForumComment.updateMany(
            { postId: targetId, isDeleted: false },
            {
              $set: {
                isDeleted: true,
                deletedAt,
                deletedBy: 'ai_moderation',
                deletionReason: 'ai_moderation'
              }
            }
          );
          await ForumPost.updateOne(
            { _id: targetId },
            {
              $set: {
                isDeleted: true,
                deletedAt,
                deletedBy: 'ai_moderation',
                deletionReason: 'ai_moderation'
              }
            }
          );
        }
      } else {
        if (hasValidObjectId) {
          await ForumComment.updateOne(
            { _id: targetId },
            {
              $set: {
                isDeleted: true,
                deletedAt: new Date(),
                deletedBy: 'ai_moderation',
                deletionReason: 'ai_moderation'
              }
            }
          );
        }
      }
    }

    let accountStatus = null;
    let violationCount = 0;

    if (moderation.decision === 'delete' && targetAuthor) {
      const violatingUser = await User.findOne({ username: String(targetAuthor).trim() });
      if (violatingUser) {
        if (violatingUser.role === 'admin') {
          if (violatingUser.status !== 'active') {
            violatingUser.status = 'active';
          }
          if ((violatingUser.violationCount || 0) !== 0) {
            violatingUser.violationCount = 0;
          }
          if (violatingUser.lastViolationAt) {
            violatingUser.lastViolationAt = null;
          }
          await violatingUser.save();
          accountStatus = 'active';
          violationCount = 0;
        } else {
          violatingUser.violationCount = (violatingUser.violationCount || 0) + 1;
          violatingUser.lastViolationAt = new Date();

          if (violatingUser.violationCount >= 3 && violatingUser.status === 'active') {
            violatingUser.status = 'suspended';
          }

          await violatingUser.save();
          accountStatus = violatingUser.status;
          violationCount = violatingUser.violationCount;
        }
      }
    }

    res.json({
      message: moderation.decision === 'delete' ? 'Nội dung vi phạm đã bị gỡ.' : 'Nội dung không vi phạm, giữ lại.',
      shouldDelete: moderation.decision === 'delete',
      reason: moderation.reason,
      confidence: moderation.confidence,
      reportId: report._id,
      accountStatus,
      violationCount
    });
  } catch (error) {
    console.error('Loi moderation report:', error);
    res.status(500).json({ message: 'Không xử lý được báo cáo nội dung.' });
  }
});

app.get('/api/moderation/reports', requireAdmin, async (req, res) => {
  try {
    const reports = await ModerationReport.find({})
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.json({ reports });
  } catch (error) {
    console.error('Loi lay moderation reports:', error);
    res.status(500).json({ message: 'Không tải được lịch sử kiểm duyệt.' });
  }
});

app.delete('/api/moderation/reports/:id', requireAdmin, async (req, res) => {
  try {
    const deleted = await ModerationReport.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: 'Không tìm thấy report để xóa.' });
    }

    res.json({ message: 'Đã xóa report kiểm duyệt.' });
  } catch (error) {
    console.error('Loi xoa moderation report:', error);
    res.status(500).json({ message: 'Không xóa được report kiểm duyệt.' });
  }
});

app.delete('/api/moderation/reports', requireAdmin, async (req, res) => {
  try {
    const result = await ModerationReport.deleteMany({});
    res.json({
      message: `Đã xóa ${result.deletedCount || 0} report kiểm duyệt.`,
      deletedCount: result.deletedCount || 0
    });
  } catch (error) {
    console.error('Loi xoa tat ca moderation reports:', error);
    res.status(500).json({ message: 'Không xóa được toàn bộ report kiểm duyệt.' });
  }
});

app.get('/api/forum/deleted/posts', requireAdmin, async (req, res) => {
  try {
    const reason = req.query.reason ? String(req.query.reason).trim() : '';
    const filter = { isDeleted: true };

    if (reason && reason !== 'all') {
      filter.deletionReason = reason;
    }

    const posts = await ForumPost.find(filter).sort({ deletedAt: -1 }).limit(100).lean();
    res.json({ posts });
  } catch (error) {
    console.error('Loi lay deleted posts:', error);
    res.status(500).json({ message: 'Không tải được danh sách bài đã xóa.' });
  }
});

app.get('/api/forum/deleted/comments', requireAdmin, async (req, res) => {
  try {
    const reason = req.query.reason ? String(req.query.reason).trim() : '';
    const filter = { isDeleted: true };

    if (reason && reason !== 'all') {
      filter.deletionReason = reason;
    }

    const comments = await ForumComment.find(filter).sort({ deletedAt: -1 }).limit(200).lean();
    res.json({ comments });
  } catch (error) {
    console.error('Loi lay deleted comments:', error);
    res.status(500).json({ message: 'Không tải được danh sách bình luận đã xóa.' });
  }
});

app.delete('/api/forum/deleted/posts/:id', requireAdmin, async (req, res) => {
  try {
    const post = await ForumPost.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ message: 'Không tìm thấy bài viết.' });
    }

    if (!post.isDeleted) {
      return res.status(400).json({ message: 'Bài viết này chưa ở trạng thái đã ẩn.' });
    }

    await ForumComment.deleteMany({ postId: post._id });
    await ForumPost.deleteOne({ _id: post._id });

    res.json({ message: 'Đã xóa vĩnh viễn bài viết và bình luận liên quan.' });
  } catch (error) {
    console.error('Loi xoa vinh vien post:', error);
    res.status(500).json({ message: 'Không xóa vĩnh viễn được bài viết.' });
  }
});

app.delete('/api/forum/deleted/comments/:id', requireAdmin, async (req, res) => {
  try {
    const comment = await ForumComment.findById(req.params.id);
    if (!comment) {
      return res.status(404).json({ message: 'Không tìm thấy bình luận.' });
    }

    if (!comment.isDeleted) {
      return res.status(400).json({ message: 'Bình luận này chưa ở trạng thái đã ẩn.' });
    }

    await ForumComment.deleteOne({ _id: comment._id });

    res.json({ message: 'Đã xóa vĩnh viễn bình luận.' });
  } catch (error) {
    console.error('Loi xoa vinh vien comment:', error);
    res.status(500).json({ message: 'Không xóa vĩnh viễn được bình luận.' });
  }
});

app.patch('/api/forum/posts/:id/restore', requireAdmin, async (req, res) => {
  try {
    const post = await ForumPost.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ message: 'Không tìm thấy bài viết.' });
    }

    post.isDeleted = false;
    post.deletedAt = null;
    post.deletedBy = null;
    post.deletionReason = null;
    await post.save();

    await ForumComment.updateMany(
      { postId: post._id, deletionReason: 'post_deleted' },
      {
        $set: {
          isDeleted: false,
          deletedAt: null,
          deletedBy: null,
          deletionReason: null
        }
      }
    );

    res.json({ message: 'Đã khôi phục bài viết.' });
  } catch (error) {
    console.error('Loi restore post:', error);
    res.status(500).json({ message: 'Không khôi phục được bài viết.' });
  }
});

app.patch('/api/forum/comments/:id/restore', requireAdmin, async (req, res) => {
  try {
    const comment = await ForumComment.findById(req.params.id);
    if (!comment) {
      return res.status(404).json({ message: 'Không tìm thấy bình luận.' });
    }

    comment.isDeleted = false;
    comment.deletedAt = null;
    comment.deletedBy = null;
    comment.deletionReason = null;
    await comment.save();

    res.json({ message: 'Đã khôi phục bình luận.' });
  } catch (error) {
    console.error('Loi restore comment:', error);
    res.status(500).json({ message: 'Không khôi phục được bình luận.' });
  }
});

// ... (API /api/chat cũ giữ nguyên bên dưới)
// Khởi tạo Gemini AI với API Key từ file .env
if (!process.env.GEMINI_API_KEY) {
  console.warn('GEMINI_API_KEY chưa được cấu hình trong file .env');
}

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// API xử lý tin nhắn chat
app.post('/api/chat', async (req, res) => {
  try {
    const { message } = req.body;
    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'Tin nhắn không được để trống.' });
    }

    console.log('Nhan tin nhan chat moi.');
    // Cấu hình Model xịn: Flash cho tốc độ siêu nhanh
    const model = genAI.getGenerativeModel({
      model: "gemini-2.5-flash",
      systemInstruction:
        "Bạn là 'Z-Mate', trợ lý ảo cho website học kỹ năng sống. Chỉ trả lời các chủ đề: kỹ năng sống, cách dùng trang web, và chỉ dẫn học tập/thực hành. Hệ thống hiện có đúng 5 nhóm kỹ năng: Võ thuật, Giao tiếp, Quản lý thời gian, Tài chính, Tư duy. Khi người dùng hỏi về học gì hoặc nên bắt đầu từ đâu, luôn gợi ý dựa trên 5 nhóm này và nhắc tên nhóm cụ thể. Nếu người dùng hỏi ngoài phạm vi này, lịch sự từ chối và hướng họ quay lại các chủ đề phù hợp. Luôn xưng 'mình' và gọi người dùng là 'cậu'. Trả lời ngắn gọn dưới 150 chữ, ưu tiên gạch đầu dòng rõ ràng."
    });

    // Cấu hình độ sáng tạo (Temperature)
    const result = await model.generateContent({
      contents: [{ role: "user", parts: [{ text: message.trim() }] }],
      generationConfig: {
        temperature: 0.7, // Mức 0.7 giúp AI nói chuyện tự nhiên, không rập khuôn
      }
    });

    // Trả kết quả về cho Website
    res.json({ reply: result.response.text() });

  } catch (error) {
    console.error("Lỗi Chatbot:", error);
    res.status(500).json({ error: 'Z-Mate đang buồn ngủ, đợi xíu nha!' });
  }
});

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDatabase();
    await ensureAdminUser();
    await seedDefaultVideoLinks();
    await seedDefaultForumPosts();
    app.listen(PORT, () => console.log(`Server Backend đang chạy ở cổng ${PORT}`));
  } catch (error) {
    console.error('Khong the khoi dong server:', error);
    process.exit(1);
  }
};

startServer();
