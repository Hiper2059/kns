const express = require('express');
const cors = require('cors');
require('dotenv').config();
const { GoogleGenerativeAI } = require('@google/generative-ai');
const mongoose = require('mongoose');

const app = express();

const allowedOrigins = (process.env.FRONTEND_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error('Origin khong duoc phep boi CORS.'));
    }
  })
);
app.use(express.json());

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
    }
  },
  {
    timestamps: true
  }
);

const User = mongoose.model('User', userSchema);

const normalizeRole = value => (value === 'admin' ? 'admin' : 'user');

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
    if (existingAdmin.role !== 'admin') {
      existingAdmin.role = 'admin';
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

    res.json({ message: 'Chào mừng cậu trở lại!', username: user.username, role: user.role });
  } catch (error) {
    console.error('Loi dang nhap:', error);
    res.status(500).json({ message: 'Lỗi hệ thống khi đăng nhập.' });
  }
});

app.get('/api/users', requireAdmin, async (req, res) => {
  try {
    const safeUsers = await User.find({}, { username: 1, role: 1, _id: 0 }).lean();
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
        "Bạn là 'Z-Mate', trợ lý ảo cho website học kỹ năng sống. Chỉ trả lời các chủ đề: kỹ năng sống, cách dùng trang web, và chỉ dẫn học tập/thực hành. Nếu người dùng hỏi ngoài phạm vi này, lịch sự từ chối và hướng họ quay lại các chủ đề phù hợp. Luôn xưng 'mình' và gọi người dùng là 'cậu'. Trả lời ngắn gọn dưới 150 chữ, ưu tiên gạch đầu dòng rõ ràng."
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
    app.listen(PORT, () => console.log(`Server Backend đang chạy ở cổng ${PORT}`));
  } catch (error) {
    console.error('Khong the khoi dong server:', error);
    process.exit(1);
  }
};

startServer();
