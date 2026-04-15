import { useCallback, useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import YouTube from 'react-youtube'
import './App.css'
import LifeSkillPlanner from './LifeSkillPlanner'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV ? 'http://localhost:5000' : 'https://kns-1.onrender.com')

const FORUM_PAGE_SIZE = 6

const categories = ['Võ thuật', 'Giao tiếp', 'Quản lý thời gian', 'Tài chính', 'Tư duy']

const defaultForumPosts = [
  {
    id: 1,
    author: 'Hải Đăng',
    category: 'Tài chính',
    title: 'Cách quản lý chi tiêu cho sinh viên năm nhất?',
    content: 'Tháng nào mình cũng nhẵn túi, xin cao nhân chỉ giáo...'
  },
  {
    id: 2,
    author: 'Minh Anh',
    category: 'Giao tiếp',
    title: 'Làm sao để bớt run khi thuyết trình?',
    content: 'Mỗi lần lên bục là tim mình đập loạn nhịp...'
  }
]

const defaultCategoryVideos = {
  'Võ thuật': [
    { _id: 'default-vt-1', url: 'https://www.youtube.com/embed/5_9Q52gE1yI', addedBy: 'system' },
    { _id: 'default-vt-2', url: 'https://www.youtube.com/embed/2X0p7k1G_L8', addedBy: 'system' }
  ],
  'Giao tiếp': [
    { _id: 'default-gt-1', url: 'https://www.youtube.com/embed/HAnw168huqA', addedBy: 'system' },
    { _id: 'default-gt-2', url: 'https://www.youtube.com/embed/t6zicFwR8jU', addedBy: 'system' }
  ],
  'Quản lý thời gian': [{ _id: 'default-qltg-1', url: 'https://www.youtube.com/embed/iONDebHX9qk', addedBy: 'system' }],
  'Tài chính': [{ _id: 'default-tc-1', url: 'https://www.youtube.com/embed/4j2emwRkeEE', addedBy: 'system' }],
  'Tư duy': [{ _id: 'default-td-1', url: 'https://www.youtube.com/embed/fD1512_XJEw', addedBy: 'system' }]
}

const groupVideosByCategory = videos => {
  const grouped = { ...defaultCategoryVideos }
  ;(videos || []).forEach(video => {
    const category = video.category || categories[0]
    if (!grouped[category]) {
      grouped[category] = []
    }
    grouped[category].push(video)
  })
  return grouped
}

const quizBank = {
  'Võ thuật': {
    id: 'vo-thuat-1',
    question: 'Trong lúc tranh luận nóng, điều đầu tiên cần làm để giữ bình tĩnh là gì?',
    options: ['Nói to hơn để lấn át', 'Hít sâu 3 nhịp và chậm lại', 'Rời nhóm chat ngay lập tức'],
    answer: 'Hít sâu 3 nhịp và chậm lại'
  },
  'Giao tiếp': {
    id: 'giao-tiep-1',
    question: 'Muốn người khác lắng nghe, kỹ thuật mở đầu tốt nhất là gì?',
    options: ['Bắt đầu bằng phán xét', 'Đặt câu hỏi mở', 'Kể thật dài về bản thân'],
    answer: 'Đặt câu hỏi mở'
  },
  'Quản lý thời gian': {
    id: 'thoi-gian-1',
    question: 'Nguyên tắc nào giúp tập trung làm việc sâu trong thời gian ngắn?',
    options: ['Pomodoro 25-5', 'Mở nhiều tab cùng lúc', 'Không lập kế hoạch'],
    answer: 'Pomodoro 25-5'
  },
  'Tài chính': {
    id: 'tai-chinh-1',
    question: 'Quy tắc cơ bản để tránh chi quá tay hàng tháng?',
    options: ['Chi trước tính sau', 'Theo dõi thu chi và đặt hạn mức', 'Vay bạn bè khi thiếu'],
    answer: 'Theo dõi thu chi và đặt hạn mức'
  },
  'Tư duy': {
    id: 'tu-duy-1',
    question: 'Tư duy phản biện bắt đầu bằng bước nào?',
    options: ['Tin ngay thông tin đầu tiên', 'Đặt câu hỏi và kiểm chứng nguồn', 'Tranh luận để thắng'],
    answer: 'Đặt câu hỏi và kiểm chứng nguồn'
  }
}

const rankTiers = [
  { name: 'Mầm non kỹ năng', min: 0 },
  { name: 'Người luyện tập', min: 30 },
  { name: 'Thủ lĩnh học tập', min: 80 },
  { name: 'Mentor cộng đồng', min: 150 },
  { name: 'Huyền thoại Z-Mate', min: 260 }
]

const getRankInfo = points => {
  const safePoints = Number(points) || 0
  let currentRank = rankTiers[0]

  for (const tier of rankTiers) {
    if (safePoints >= tier.min) {
      currentRank = tier
    }
  }

  const nextRank = rankTiers.find(tier => tier.min > safePoints)
  return {
    currentRank,
    nextRank,
    pointsToNext: nextRank ? nextRank.min - safePoints : 0
  }
}

const getYouTubeVideoId = url => {
  if (!url) return ''
  const cleanUrl = url.split('?')[0]
  const [, id = ''] = cleanUrl.split('/embed/')
  return id
}

const normalizeText = value =>
  String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()

function App() {
  const [isAuthOpen, setIsAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState('login')
  const [currentUser, setCurrentUser] = useState(() => {
    const storedUser = localStorage.getItem('zmate_current_user')
    return storedUser || null
  })
  const [currentRole, setCurrentRole] = useState(() => localStorage.getItem('zmate_current_role') || 'user')
  const [authData, setAuthData] = useState({ username: '', password: '' })
  const [activeTab, setActiveTab] = useState('home')
  const [isChatOpen, setIsChatOpen] = useState(false)
  const [selectedCategory, setSelectedCategory] = useState(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [forumPage, setForumPage] = useState(1)
  const [isAuthLoading, setIsAuthLoading] = useState(false)

  const handleAuth = async () => {
    if (!authData.username.trim() || !authData.password.trim()) {
      alert('Cậu điền đầy đủ tên đăng nhập và mật khẩu nhé!')
      return
    }

    const endpoint = authMode === 'login' ? '/api/login' : '/api/register'
    setIsAuthLoading(true)
    try {
      const res = await axios.post(`${API_BASE_URL}${endpoint}`, {
        username: authData.username.trim(),
        password: authData.password.trim()
      })

      alert(res.data.message)
      if (authMode === 'login') {
        setCurrentUser(res.data.username)
        setCurrentRole(res.data.role || 'user')
        localStorage.setItem('zmate_current_user', res.data.username)
        localStorage.setItem('zmate_current_role', res.data.role || 'user')
        setIsAuthOpen(false)
        setAuthData({ username: '', password: '' })
      } else {
        setAuthMode('login')
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Có lỗi xảy ra!')
    } finally {
      setIsAuthLoading(false)
    }
  }

  const [input, setInput] = useState('')
  const [messages, setMessages] = useState([
    {
      sender: 'bot',
      text:
        'Chào cậu! Mình là Z-Mate. Kỹ năng hiện có: Võ thuật, Giao tiếp, Quản lý thời gian, Tài chính, Tư duy. Cậu cứ hỏi, mình sẽ hiện nút để bấm trực tiếp.'
    }
  ])
  const [isLoading, setIsLoading] = useState(false)

  const [forumPosts, setForumPosts] = useState([])
  const [newPost, setNewPost] = useState({ title: '', content: '', category: 'Võ thuật' })
  const [commentsByPost, setCommentsByPost] = useState({})
  const [commentDrafts, setCommentDrafts] = useState({})
  const [pointsByUser, setPointsByUser] = useState(() => {
    const savedPoints = localStorage.getItem('zmate_points_by_user')
    return savedPoints ? JSON.parse(savedPoints) : {}
  })
  const [watchedVideosByUser, setWatchedVideosByUser] = useState(() => {
    const savedWatched = localStorage.getItem('zmate_watched_videos')
    return savedWatched ? JSON.parse(savedWatched) : {}
  })
  const [completedQuizByUser, setCompletedQuizByUser] = useState(() => {
    const savedQuiz = localStorage.getItem('zmate_completed_quiz')
    return savedQuiz ? JSON.parse(savedQuiz) : {}
  })
  const [selectedQuizAnswer, setSelectedQuizAnswer] = useState('')
  const [quizFeedback, setQuizFeedback] = useState('')
  const [managedUsers, setManagedUsers] = useState([])
  const [isLoadingUsers, setIsLoadingUsers] = useState(false)
  const [categoryVideos, setCategoryVideos] = useState(defaultCategoryVideos)
  const [newVideoData, setNewVideoData] = useState({ category: categories[0], url: '' })
  const [moderationReports, setModerationReports] = useState([])
  const [isLoadingReports, setIsLoadingReports] = useState(false)
  const [deletedPosts, setDeletedPosts] = useState([])
  const [isLoadingDeletedPosts, setIsLoadingDeletedPosts] = useState(false)
  const [deletedComments, setDeletedComments] = useState([])
  const [isLoadingDeletedComments, setIsLoadingDeletedComments] = useState(false)
  const [deletedReasonFilter, setDeletedReasonFilter] = useState('all')

  useEffect(() => {
    localStorage.setItem('zmate_points_by_user', JSON.stringify(pointsByUser))
  }, [pointsByUser])

  useEffect(() => {
    localStorage.setItem('zmate_watched_videos', JSON.stringify(watchedVideosByUser))
  }, [watchedVideosByUser])

  useEffect(() => {
    localStorage.setItem('zmate_completed_quiz', JSON.stringify(completedQuizByUser))
  }, [completedQuizByUser])

  useEffect(() => {
    setSelectedQuizAnswer('')
    setQuizFeedback('')
  }, [selectedCategory])

  useEffect(() => {
    setForumPage(1)
  }, [searchTerm])

  const filteredForumPosts = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase()
    if (!keyword) {
      return forumPosts
    }

    return forumPosts.filter(
      post =>
        post.title.toLowerCase().includes(keyword) ||
        post.content.toLowerCase().includes(keyword) ||
        post.category.toLowerCase().includes(keyword)
    )
  }, [forumPosts, searchTerm])

  const forumTotalPages = useMemo(() => {
    return Math.max(1, Math.ceil(filteredForumPosts.length / FORUM_PAGE_SIZE))
  }, [filteredForumPosts.length])

  const paginatedForumPosts = useMemo(() => {
    const start = (forumPage - 1) * FORUM_PAGE_SIZE
    return filteredForumPosts.slice(start, start + FORUM_PAGE_SIZE)
  }, [filteredForumPosts, forumPage])

  useEffect(() => {
    if (forumPage > forumTotalPages) {
      setForumPage(forumTotalPages)
    }
  }, [forumPage, forumTotalPages])

  const fetchForumData = useCallback(async () => {
    try {
      const [postsResponse, commentsResponse] = await Promise.all([
        axios.get(`${API_BASE_URL}/api/forum/posts`),
        axios.get(`${API_BASE_URL}/api/forum/comments`)
      ])

      const normalizedPosts = (postsResponse.data.posts || []).map(post => ({
        id: post._id,
        author: post.author,
        category: post.category,
        title: post.title,
        content: post.content
      }))

      const groupedComments = (commentsResponse.data.comments || []).reduce((acc, comment) => {
        const postId = String(comment.postId)
        if (!acc[postId]) {
          acc[postId] = []
        }
        acc[postId].push({
          id: comment._id,
          author: comment.author,
          text: comment.text
        })
        return acc
      }, {})

      setForumPosts(normalizedPosts)
      setCommentsByPost(groupedComments)
    } catch {
      setForumPosts(defaultForumPosts)
      setCommentsByPost({})
    }
  }, [])

  const getChatActionSuggestions = userText => {
    const normalizedInput = normalizeText(userText)
    const suggestions = []
    const skillKeywordMap = {
      'Võ thuật': ['vo thuat', 'vo', 'martial'],
      'Giao tiếp': ['giao tiep', 'giao tiep ung xu', 'communication'],
      'Quản lý thời gian': ['quan ly thoi gian', 'thoi gian', 'time management', 'pomodoro'],
      'Tài chính': ['tai chinh', 'tien bac', 'chi tieu', 'money', 'finance'],
      'Tư duy': ['tu duy', 'phan bien', 'critical thinking', 'mindset']
    }

    const addSuggestion = action => {
      if (!suggestions.find(item => item.id === action.id)) {
        suggestions.push(action)
      }
    }

    if (
      normalizedInput.includes('dang nhap') ||
      normalizedInput.includes('login') ||
      normalizedInput.includes('tai khoan')
    ) {
      addSuggestion({ id: 'login', label: 'Đăng nhập' })
      addSuggestion({ id: 'register', label: 'Đăng ký' })
    }

    if (
      normalizedInput.includes('dien dan') ||
      normalizedInput.includes('forum') ||
      normalizedInput.includes('thao luan') ||
      normalizedInput.includes('dang bai') ||
      normalizedInput.includes('binh luan')
    ) {
      addSuggestion({ id: 'go-forum', label: 'Mở Diễn đàn' })
    }

    if (
      normalizedInput.includes('trang chu') ||
      normalizedInput.includes('tong quan') ||
      normalizedInput.includes('xep hang') ||
      normalizedInput.includes('rank')
    ) {
      addSuggestion({ id: 'go-home', label: 'Về Trang chủ' })
      addSuggestion({ id: 'go-overview', label: 'Mở Tổng quan' })
    }

    if (
      normalizedInput.includes('video') ||
      normalizedInput.includes('bai giang') ||
      normalizedInput.includes('hoc') ||
      normalizedInput.includes('ky nang') ||
      normalizedInput.includes('co nhung ky nang nao') ||
      normalizedInput.includes('co gi de hoc')
    ) {
      categories.forEach(category => {
        addSuggestion({ id: `open-category:${category}`, label: `Học ${category}` })
      })
    }

    Object.entries(skillKeywordMap).forEach(([category, keywords]) => {
      if (keywords.some(keyword => normalizedInput.includes(keyword))) {
        addSuggestion({ id: `open-category:${category}`, label: `Mở ${category}` })
      }
    })

    if (!suggestions.length) {
      addSuggestion({ id: 'go-home', label: 'Trang chủ' })
      addSuggestion({ id: 'go-forum', label: 'Diễn đàn' })
      addSuggestion({ id: 'login', label: 'Đăng nhập' })
      categories.forEach(category => {
        addSuggestion({ id: `open-category:${category}`, label: `Học ${category}` })
      })
    }

    return suggestions.slice(0, 10)
  }

  const handleChatAction = actionId => {
    if (actionId === 'go-home') {
      setActiveTab('home')
      return
    }

    if (actionId === 'go-overview') {
      setActiveTab('home')
      setSelectedCategory(null)
      return
    }

    if (actionId === 'go-forum') {
      setActiveTab('forum')
      setSelectedCategory(null)
      return
    }

    if (actionId === 'login') {
      setIsAuthOpen(true)
      setAuthMode('login')
      return
    }

    if (actionId === 'register') {
      setIsAuthOpen(true)
      setAuthMode('register')
      return
    }

    if (actionId.startsWith('open-category:')) {
      const category = actionId.split(':')[1]
      if (category && categories.includes(category)) {
        setActiveTab('home')
        setSelectedCategory(category)
      }
    }
  }

  const sendMessage = async () => {
    if (!input.trim()) return

    const userText = input.trim()
    const newMessages = [...messages, { sender: 'user', text: userText }]
    setMessages(newMessages)
    setInput('')
    setIsLoading(true)
    const actionSuggestions = getChatActionSuggestions(userText)

    try {
      const response = await axios.post(`${API_BASE_URL}/api/chat`, { message: userText })
      setMessages([
        ...newMessages,
        {
          sender: 'bot',
          text: `${response.data.reply}\n\nCậu có thể bấm nhanh các chức năng bên dưới:`,
          actions: actionSuggestions
        }
      ])
    } catch {
      setMessages([
        ...newMessages,
        {
          sender: 'bot',
          text: 'Z-Mate buồn ngủ rồi, kết nối bị lỗi nha! Mình vẫn để sẵn nút chức năng để cậu thao tác nhanh nè:',
          actions: actionSuggestions
        }
      ])
    }
    setIsLoading(false)
  }

  const ensureAuthenticated = (actionLabel = 'thực hiện thao tác này') => {
    if (currentUser) {
      return true
    }

    alert(`Cậu cần đăng nhập để ${actionLabel}.`)
    setIsAuthOpen(true)
    setAuthMode('login')
    return false
  }

  const awardPoints = (amount, reason) => {
    if (!currentUser) {
      return
    }

    setPointsByUser(prev => ({
      ...prev,
      [currentUser]: (prev[currentUser] || 0) + amount
    }))
    alert(`+${amount} điểm: ${reason}`)
  }

  const handlePostSubmit = async (overrideCategory = null) => {
    if (!ensureAuthenticated('đăng bài')) {
      return
    }

    if (!newPost.title.trim() || !newPost.content.trim()) {
      alert('Cậu điền đủ tiêu đề và nội dung nhé!')
      return
    }

    const postCategory = overrideCategory || newPost.category

    try {
      const response = await axios.post(
        `${API_BASE_URL}/api/forum/posts`,
        {
          title: newPost.title.trim(),
          content: newPost.content.trim(),
          category: postCategory
        },
        {
          headers: {
            'x-user': currentUser
          }
        }
      )

      const createdPost = response.data.post
      setForumPosts(prevPosts => [
        {
          id: createdPost._id,
          author: createdPost.author,
          title: createdPost.title,
          content: createdPost.content,
          category: createdPost.category
        },
        ...prevPosts
      ])
      setNewPost({ title: '', content: '', category: categories[0] })
    } catch (error) {
      alert(error.response?.data?.message || 'Không đăng được bài viết.')
    }
  }

  const handleAddComment = async postId => {
    if (!ensureAuthenticated('bình luận')) {
      return
    }

    const draft = (commentDrafts[postId] || '').trim()
    if (!draft) {
      alert('Cậu nhập nội dung bình luận trước nhé!')
      return
    }

    try {
      const response = await axios.post(
        `${API_BASE_URL}/api/forum/comments`,
        {
          postId,
          text: draft
        },
        {
          headers: {
            'x-user': currentUser
          }
        }
      )

      const createdComment = response.data.comment

      setCommentsByPost(prev => ({
        ...prev,
        [postId]: [
          ...(prev[postId] || []),
          {
            id: createdComment._id,
            author: createdComment.author,
            text: createdComment.text
          }
        ]
      }))

      setCommentDrafts(prev => ({
        ...prev,
        [postId]: ''
      }))
    } catch (error) {
      alert(error.response?.data?.message || 'Không gửi được bình luận.')
    }
  }

  const handleVideoEnded = (category, url, index) => {
    if (!ensureAuthenticated('xem video để nhận điểm')) {
      return
    }

    const videoKey = `${category}-${index}-${url}`
    const watchedByCurrentUser = watchedVideosByUser[currentUser] || {}

    if (watchedByCurrentUser[videoKey]) {
      alert('Video này cậu đã nhận điểm rồi nha.')
      return
    }

    setWatchedVideosByUser(prev => ({
      ...prev,
      [currentUser]: {
        ...(prev[currentUser] || {}),
        [videoKey]: true
      }
    }))

    awardPoints(10, 'Hoàn thành một video học tập')
  }

  const handleSubmitQuiz = () => {
    if (!selectedCategory || !quizBank[selectedCategory]) {
      return
    }

    if (!ensureAuthenticated('trả lời câu hỏi')) {
      return
    }

    if (!selectedQuizAnswer) {
      setQuizFeedback('Cậu chọn đáp án trước rồi gửi nhé.')
      return
    }

    const quiz = quizBank[selectedCategory]
    const quizKey = `${selectedCategory}-${quiz.id}`
    const completedByCurrentUser = completedQuizByUser[currentUser] || {}

    if (completedByCurrentUser[quizKey]) {
      setQuizFeedback('Câu hỏi này cậu đã hoàn thành và nhận điểm rồi.')
      return
    }

    if (selectedQuizAnswer === quiz.answer) {
      setCompletedQuizByUser(prev => ({
        ...prev,
        [currentUser]: {
          ...(prev[currentUser] || {}),
          [quizKey]: true
        }
      }))
      setQuizFeedback('Chính xác! Cậu vừa nhận thêm 15 điểm.')
      awardPoints(15, 'Trả lời đúng câu hỏi kỹ năng')
      return
    }

    setQuizFeedback('Chưa đúng rồi, cậu thử lại nhé.')
  }

  const fetchManagedUsers = useCallback(async () => {
    if (!currentUser || currentRole !== 'admin') {
      return
    }

    setIsLoadingUsers(true)
    try {
      const response = await axios.get(`${API_BASE_URL}/api/users`, {
        headers: {
          'x-admin-user': currentUser
        }
      })
      setManagedUsers(response.data.users || [])
    } catch (error) {
      alert(error.response?.data?.message || 'Không tải được danh sách user.')
    } finally {
      setIsLoadingUsers(false)
    }
  }, [currentRole, currentUser])

  const fetchVideos = useCallback(async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/api/videos`)
      setCategoryVideos(groupVideosByCategory(response.data.videos || []))
    } catch {
      setCategoryVideos(defaultCategoryVideos)
    }
  }, [])

  const fetchModerationReports = useCallback(async () => {
    if (!currentUser || currentRole !== 'admin') {
      return
    }

    setIsLoadingReports(true)
    try {
      const response = await axios.get(`${API_BASE_URL}/api/moderation/reports`, {
        headers: {
          'x-admin-user': currentUser
        }
      })
      setModerationReports(response.data.reports || [])
    } catch (error) {
      alert(error.response?.data?.message || 'Không tải được lịch sử kiểm duyệt.')
    } finally {
      setIsLoadingReports(false)
    }
  }, [currentRole, currentUser])

  const fetchDeletedPosts = useCallback(async () => {
    if (!currentUser || currentRole !== 'admin') {
      return
    }

    setIsLoadingDeletedPosts(true)
    try {
      const response = await axios.get(`${API_BASE_URL}/api/forum/deleted/posts`, {
        params: {
          reason: deletedReasonFilter
        },
        headers: {
          'x-admin-user': currentUser
        }
      })
      setDeletedPosts(response.data.posts || [])
    } catch (error) {
      alert(error.response?.data?.message || 'Không tải được danh sách bài đã ẩn.')
    } finally {
      setIsLoadingDeletedPosts(false)
    }
  }, [currentRole, currentUser, deletedReasonFilter])

  const fetchDeletedComments = useCallback(async () => {
    if (!currentUser || currentRole !== 'admin') {
      return
    }

    setIsLoadingDeletedComments(true)
    try {
      const response = await axios.get(`${API_BASE_URL}/api/forum/deleted/comments`, {
        params: {
          reason: deletedReasonFilter
        },
        headers: {
          'x-admin-user': currentUser
        }
      })
      setDeletedComments(response.data.comments || [])
    } catch (error) {
      alert(error.response?.data?.message || 'Không tải được danh sách bình luận đã ẩn.')
    } finally {
      setIsLoadingDeletedComments(false)
    }
  }, [currentRole, currentUser, deletedReasonFilter])

  const handleRoleChange = async (username, role) => {
    if (!currentUser || currentRole !== 'admin') {
      return
    }

    try {
      const response = await axios.patch(
        `${API_BASE_URL}/api/users/role`,
        { username, role },
        {
          headers: {
            'x-admin-user': currentUser
          }
        }
      )
      alert(response.data.message)
      fetchManagedUsers()
    } catch (error) {
      alert(error.response?.data?.message || 'Không cập nhật được vai trò user.')
    }
  }

  const handleStatusChange = async (username, status) => {
    if (!currentUser || currentRole !== 'admin') {
      return
    }

    try {
      const response = await axios.patch(
        `${API_BASE_URL}/api/users/status`,
        { username, status },
        {
          headers: {
            'x-admin-user': currentUser
          }
        }
      )
      alert(response.data.message)
      fetchManagedUsers()
    } catch (error) {
      alert(error.response?.data?.message || 'Không cập nhật được trạng thái tài khoản.')
    }
  }

  const handleDeleteUser = async username => {
    if (!currentUser || currentRole !== 'admin') {
      return
    }

    if (!window.confirm(`Cậu có chắc muốn xóa tài khoản ${username}?`)) {
      return
    }

    try {
      const response = await axios.delete(`${API_BASE_URL}/api/users/${encodeURIComponent(username)}`, {
        headers: {
          'x-admin-user': currentUser
        }
      })
      alert(response.data.message)
      fetchManagedUsers()
    } catch (error) {
      alert(error.response?.data?.message || 'Không xóa được tài khoản.')
    }
  }

  const handleAddVideo = async () => {
    if (!currentUser || currentRole !== 'admin') {
      return
    }

    if (!newVideoData.url.trim()) {
      alert('Cậu nhập link YouTube trước nhé.')
      return
    }

    try {
      const response = await axios.post(
        `${API_BASE_URL}/api/videos`,
        {
          category: newVideoData.category,
          url: newVideoData.url.trim()
        },
        {
          headers: {
            'x-admin-user': currentUser
          }
        }
      )
      alert(response.data.message)
      setNewVideoData({ category: newVideoData.category, url: '' })
      fetchVideos()
    } catch (error) {
      alert(error.response?.data?.message || 'Không thêm được video.')
    }
  }

  const handleDeleteVideo = async videoId => {
    if (!currentUser || currentRole !== 'admin') {
      return
    }

    if (!window.confirm('Cậu có chắc muốn xóa video này?')) {
      return
    }

    try {
      const response = await axios.delete(`${API_BASE_URL}/api/videos/${videoId}`, {
        headers: {
          'x-admin-user': currentUser
        }
      })
      alert(response.data.message)
      fetchVideos()
    } catch (error) {
      alert(error.response?.data?.message || 'Không xóa được video.')
    }
  }

  const handleAdminDeletePost = async post => {
    if (!currentUser || currentRole !== 'admin') {
      return
    }

    if (!window.confirm(`Xóa bài viết "${post.title}" của ${post.author}?`)) {
      return
    }

    try {
      const response = await axios.delete(`${API_BASE_URL}/api/forum/posts/${post.id}`, {
        headers: {
          'x-user': currentUser
        }
      })

      alert(response.data.message || 'Đã xóa bài viết.')
      setForumPosts(prev => prev.filter(item => String(item.id) !== String(post.id)))
      setCommentsByPost(prev => {
        const next = { ...prev }
        delete next[String(post.id)]
        return next
      })
      fetchDeletedPosts()
      fetchDeletedComments()
    } catch (error) {
      alert(error.response?.data?.message || 'Không xóa được bài viết.')
    }
  }

  const handleRestorePost = async postId => {
    if (!currentUser || currentRole !== 'admin') {
      return
    }

    try {
      const response = await axios.patch(
        `${API_BASE_URL}/api/forum/posts/${postId}/restore`,
        {},
        {
          headers: {
            'x-admin-user': currentUser
          }
        }
      )

      alert(response.data.message || 'Đã khôi phục bài viết.')
      fetchDeletedPosts()
      fetchDeletedComments()
      fetchForumData()
    } catch (error) {
      alert(error.response?.data?.message || 'Không khôi phục được bài viết.')
    }
  }

  const handleRestoreComment = async commentId => {
    if (!currentUser || currentRole !== 'admin') {
      return
    }

    try {
      const response = await axios.patch(
        `${API_BASE_URL}/api/forum/comments/${commentId}/restore`,
        {},
        {
          headers: {
            'x-admin-user': currentUser
          }
        }
      )

      alert(response.data.message || 'Đã khôi phục bình luận.')
      fetchDeletedComments()
      fetchForumData()
    } catch (error) {
      alert(error.response?.data?.message || 'Không khôi phục được bình luận.')
    }
  }

  const handlePermanentDeletePost = async postId => {
    if (!currentUser || currentRole !== 'admin') {
      return
    }

    if (!window.confirm('Xóa vĩnh viễn bài viết này? Dữ liệu sẽ không thể khôi phục.')) {
      return
    }

    try {
      const response = await axios.delete(`${API_BASE_URL}/api/forum/deleted/posts/${postId}`, {
        headers: {
          'x-admin-user': currentUser
        }
      })

      alert(response.data.message || 'Đã xóa vĩnh viễn bài viết.')
      fetchDeletedPosts()
      fetchDeletedComments()
      fetchForumData()
    } catch (error) {
      alert(error.response?.data?.message || 'Không xóa vĩnh viễn được bài viết.')
    }
  }

  const handlePermanentDeleteComment = async commentId => {
    if (!currentUser || currentRole !== 'admin') {
      return
    }

    if (!window.confirm('Xóa vĩnh viễn bình luận này? Dữ liệu sẽ không thể khôi phục.')) {
      return
    }

    try {
      const response = await axios.delete(`${API_BASE_URL}/api/forum/deleted/comments/${commentId}`, {
        headers: {
          'x-admin-user': currentUser
        }
      })

      alert(response.data.message || 'Đã xóa vĩnh viễn bình luận.')
      fetchDeletedComments()
      fetchForumData()
    } catch (error) {
      alert(error.response?.data?.message || 'Không xóa vĩnh viễn được bình luận.')
    }
  }

  const handleDeleteModerationReport = async reportId => {
    if (!currentUser || currentRole !== 'admin') {
      return
    }

    if (!window.confirm('Xóa report kiểm duyệt AI này?')) {
      return
    }

    try {
      const response = await axios.delete(`${API_BASE_URL}/api/moderation/reports/${reportId}`, {
        headers: {
          'x-admin-user': currentUser
        }
      })

      alert(response.data.message || 'Đã xóa report kiểm duyệt.')
      setModerationReports(prev => prev.filter(report => String(report._id) !== String(reportId)))
    } catch (error) {
      alert(error.response?.data?.message || 'Không xóa được report kiểm duyệt.')
    }
  }

  const handleClearModerationReports = async () => {
    if (!currentUser || currentRole !== 'admin') {
      return
    }

    if (!window.confirm('Xóa toàn bộ lịch sử kiểm duyệt AI?')) {
      return
    }

    try {
      const response = await axios.delete(`${API_BASE_URL}/api/moderation/reports`, {
        headers: {
          'x-admin-user': currentUser
        }
      })

      alert(response.data.message || 'Đã xóa toàn bộ lịch sử kiểm duyệt.')
      setModerationReports([])
    } catch (error) {
      alert(error.response?.data?.message || 'Không xóa được toàn bộ lịch sử kiểm duyệt.')
    }
  }

  const handleReportContent = async ({ targetType, targetId, targetAuthor, content }) => {
    if (!ensureAuthenticated('báo cáo nội dung')) {
      return
    }

    try {
      const response = await axios.post(`${API_BASE_URL}/api/moderation/report`, {
        targetType,
        targetId: String(targetId),
        targetAuthor,
        content,
        reporter: currentUser
      })

      const payload = response.data || {}

      if (payload.shouldDelete) {
        if (targetType === 'post') {
          setForumPosts(prev => prev.filter(post => String(post.id) !== String(targetId)))
          setCommentsByPost(prev => {
            const clone = { ...prev }
            delete clone[String(targetId)]
            return clone
          })
        } else {
          setCommentsByPost(prev => {
            const next = { ...prev }
            Object.keys(next).forEach(postId => {
              next[postId] = (next[postId] || []).filter(comment => String(comment.id) !== String(targetId))
            })
            return next
          })
        }
      }

      const moderationText = payload.reason ? `Lý do: ${payload.reason}` : 'Đã xử lý báo cáo.'
      const accountText =
        payload.accountStatus && targetAuthor
          ? ` Tài khoản ${targetAuthor}: ${payload.accountStatus} (${payload.violationCount || 0} lỗi).`
          : ''
      alert(`${payload.message || 'Đã gửi report.'} ${moderationText}${accountText}`)

      if (currentRole === 'admin' && activeTab === 'manage') {
        fetchManagedUsers()
        fetchModerationReports()
        fetchDeletedPosts()
        fetchDeletedComments()
      }
    } catch (error) {
      alert(error.response?.data?.message || 'Không gửi được report.')
    }
  }

  const handleLogout = () => {
    setCurrentUser(null)
    setCurrentRole('user')
    localStorage.removeItem('zmate_current_user')
    localStorage.removeItem('zmate_current_role')
  }

  const handleBrandClick = () => {
    setActiveTab('home')
    setSelectedCategory(null)
    window.location.reload()
  }

  useEffect(() => {
    fetchVideos()
  }, [fetchVideos])

  useEffect(() => {
    fetchForumData()
  }, [fetchForumData])

  useEffect(() => {
    if (activeTab === 'manage' && currentRole === 'admin') {
      fetchManagedUsers()
      fetchModerationReports()
      fetchDeletedPosts()
      fetchDeletedComments()
    }
  }, [
    activeTab,
    currentRole,
    fetchManagedUsers,
    fetchModerationReports,
    fetchDeletedPosts,
    fetchDeletedComments
  ])

  const postsBySelectedCategory = useMemo(() => {
    if (!selectedCategory) {
      return []
    }
    return filteredForumPosts.filter(post => post.category === selectedCategory)
  }, [filteredForumPosts, selectedCategory])

  const totalPosts = forumPosts.length
  const totalCategories = categories.length
  const currentUserPoints = currentUser ? pointsByUser[currentUser] || 0 : 0
  const { currentRank, nextRank, pointsToNext } = useMemo(
    () => getRankInfo(currentUserPoints),
    [currentUserPoints]
  )

  const rankLeaderboard = useMemo(() => {
    return Object.entries(pointsByUser)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
  }, [pointsByUser])

  const currentQuiz = selectedCategory ? quizBank[selectedCategory] : null
  const currentQuizKey = currentQuiz && selectedCategory ? `${selectedCategory}-${currentQuiz.id}` : null
  const isCurrentQuizDone =
    currentUser && currentQuizKey ? Boolean(completedQuizByUser[currentUser]?.[currentQuizKey]) : false

  const topContributors = useMemo(() => {
    const score = forumPosts.reduce((acc, post) => {
      acc[post.author] = (acc[post.author] || 0) + 1
      return acc
    }, {})

    return Object.entries(score)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
  }, [forumPosts])

  const goToForumTab = () => {
    setActiveTab('forum')
    setSelectedCategory(null)
  }

  return (
    <div className="app-container">
      <header className="navbar">
        <div
          className="logo-zone clickable-brand"
          onClick={handleBrandClick}
          role="button"
          tabIndex={0}
          onKeyDown={e => e.key === 'Enter' && handleBrandClick()}
        >
          <h1 className="logo">Z-Mate Hub</h1>
          <p className="tagline">Kỹ năng sống cho thế hệ trẻ</p>
        </div>

        <nav className="nav-links">
          <button className={activeTab === 'home' ? 'active' : ''} onClick={() => setActiveTab('home')}>
            Trang chủ
          </button>
          <button className={activeTab === 'forum' ? 'active' : ''} onClick={goToForumTab}>
            Diễn đàn
          </button>
          <button className={activeTab === 'lms' ? 'active' : ''} onClick={() => setActiveTab('lms')}>
            LMS
          </button>
          {currentRole === 'admin' && (
            <button className={activeTab === 'manage' ? 'active' : ''} onClick={() => setActiveTab('manage')}>
              Quản lý user
            </button>
          )}
        </nav>

        <div className="auth-buttons">
          {currentUser ? (
            <>
              <span className="user-name">Chào, {currentUser}</span>
              <span className="rank-pill">{currentRank.name} · {currentUserPoints} điểm</span>
              <button className="btn-login" onClick={handleLogout}>
                Đăng xuất
              </button>
            </>
          ) : (
            <>
              <button
                className="btn-login"
                onClick={() => {
                  setIsAuthOpen(true)
                  setAuthMode('login')
                }}
              >
                Đăng nhập
              </button>
              <button
                className="btn-register"
                onClick={() => {
                  setIsAuthOpen(true)
                  setAuthMode('register')
                }}
              >
                Đăng ký
              </button>
            </>
          )}
        </div>
      </header>

      {isAuthOpen && (
        <div className="auth-overlay">
          <div className="auth-modal">
            <button className="close-btn" onClick={() => setIsAuthOpen(false)}>
              ×
            </button>
            <h2>{authMode === 'login' ? 'Đăng nhập' : 'Đăng ký tài khoản'}</h2>
            <input
              type="text"
              placeholder="Tên đăng nhập"
              value={authData.username}
              onChange={e => setAuthData({ ...authData, username: e.target.value })}
            />
            <input
              type="password"
              placeholder="Mật khẩu"
              value={authData.password}
              onChange={e => setAuthData({ ...authData, password: e.target.value })}
            />
            <button className="btn-post" onClick={handleAuth} disabled={isAuthLoading}>
              {isAuthLoading ? 'Đang xử lý...' : authMode === 'login' ? 'Vào ngay' : 'Tạo tài khoản'}
            </button>
            <p
              onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}
              className="auth-switch"
            >
              {authMode === 'login' ? 'Chưa có tài khoản? Đăng ký ngay' : 'Đã có tài khoản? Đăng nhập'}
            </p>
          </div>
        </div>
      )}

      <main className="main-content">
        {activeTab === 'home' && (
          <div className="home-view">
            <div className="hero-section">
              <div className="search-bar">
                <input
                  type="text"
                  placeholder="Tìm kiếm kỹ năng, bài viết..."
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                />
                <button className="btn-search" onClick={goToForumTab}>
                  Khám phá diễn đàn
                </button>
              </div>

              <div className="kpi-row">
                <div className="kpi-card">
                  <span>Tổng bài viết</span>
                  <strong>{totalPosts}</strong>
                </div>
                <div className="kpi-card">
                  <span>Danh mục học tập</span>
                  <strong>{totalCategories}</strong>
                </div>
                <div className="kpi-card">
                  <span>Thành viên nổi bật</span>
                  <strong>{topContributors.length ? topContributors[0][0] : 'Chưa có'}</strong>
                </div>
              </div>

              <div className="rank-board">
                <div className="rank-progress-card">
                  <h3>Hệ thống rank cá nhân</h3>
                  {currentUser ? (
                    <>
                      <p>
                        Cấp hiện tại: <strong>{currentRank.name}</strong> với <strong>{currentUserPoints}</strong> điểm.
                      </p>
                      <p>
                        {nextRank
                          ? `Cần thêm ${pointsToNext} điểm để lên ${nextRank.name}.`
                          : 'Cậu đã chạm cấp cao nhất, quá đỉnh!'}
                      </p>
                    </>
                  ) : (
                    <p>Đăng nhập để theo dõi điểm và rank của cậu.</p>
                  )}
                </div>

                <div className="rank-progress-card leaderboard-card">
                  <h3>Bảng xếp hạng điểm</h3>
                  {rankLeaderboard.length ? (
                    rankLeaderboard.map(([username, points], idx) => (
                      <div key={username} className="leaderboard-row">
                        <span>#{idx + 1} {username}</span>
                        <strong>{points} điểm</strong>
                      </div>
                    ))
                  ) : (
                    <p>Chưa có dữ liệu xếp hạng.</p>
                  )}
                </div>
              </div>

              <div className="hero-content">
                <div className="sidebar-categories">
                  <h3>Danh mục kỹ năng</h3>
                  <ul>
                    <li
                      onClick={() => setSelectedCategory(null)}
                      className={selectedCategory === null ? 'active-cat' : ''}
                    >
                      🌟 Tổng quan
                    </li>
                    {categories.map((cat, index) => (
                      <li
                        key={index}
                        onClick={() => setSelectedCategory(cat)}
                        className={selectedCategory === cat ? 'active-cat' : ''}
                      >
                        {cat} <span>&gt;</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="main-panel">
                  {!selectedCategory && (
                    <div className="banner">
                      <h2>Phát triển bản thân, Kiến tạo tương lai</h2>
                      <p>Hệ sinh thái rèn luyện kỹ năng sống dành riêng cho thế hệ trẻ.</p>
                      <button className="btn-post banner-cta" onClick={() => setSelectedCategory(categories[0])}>
                        Bắt đầu học ngay
                      </button>
                    </div>
                  )}

                  {selectedCategory && (
                    <div className="category-detail">
                      <h2 className="cat-title">Học kỹ năng: {selectedCategory}</h2>

                      <div className="video-section">
                        <h3>Bài giảng video</h3>
                        <div className="video-grid">
                          {(categoryVideos[selectedCategory] || []).map((video, index) => (
                            <div key={video._id || `${video.url}-${index}`} className="video-card">
                              <YouTube
                                videoId={getYouTubeVideoId(video.url)}
                                title={`Video bài giảng ${selectedCategory} ${index + 1}`}
                                className="video-frame-wrap"
                                iframeClassName="video-frame"
                                opts={{
                                  width: '100%',
                                  height: '220',
                                  playerVars: { modestbranding: 1, rel: 0 }
                                }}
                                onEnd={() => handleVideoEnded(selectedCategory, video.url, index)}
                              />
                              <p className="video-note">
                                {currentUser && watchedVideosByUser[currentUser]?.[`${selectedCategory}-${index}-${video.url}`]
                                  ? 'Đã xem hết video này và nhận +10 điểm.'
                                  : 'Hệ thống chỉ cộng điểm khi video chạy hết đến cuối (+10 điểm).'}
                              </p>
                              {currentRole === 'admin' && (
                                <button
                                  className="btn-danger"
                                  onClick={() => handleDeleteVideo(video._id)}
                                  disabled={!video._id || String(video._id).startsWith('default-')}
                                >
                                  Xóa video
                                </button>
                              )}
                            </div>
                          ))}
                          {!(categoryVideos[selectedCategory]) && <p>Chưa có video nào cho mục này.</p>}
                        </div>
                      </div>

                      {currentQuiz && (
                        <div className="quiz-card">
                          <h3>Thử thách câu hỏi nhanh (+15 điểm)</h3>
                          <p>{currentQuiz.question}</p>

                          <div className="quiz-options">
                            {currentQuiz.options.map(option => (
                              <label key={option} className="quiz-option-item">
                                <input
                                  type="radio"
                                  name={`quiz-${currentQuiz.id}`}
                                  value={option}
                                  checked={selectedQuizAnswer === option}
                                  onChange={e => setSelectedQuizAnswer(e.target.value)}
                                  disabled={isCurrentQuizDone}
                                />
                                <span>{option}</span>
                              </label>
                            ))}
                          </div>

                          <button className="btn-post" onClick={handleSubmitQuiz} disabled={isCurrentQuizDone}>
                            {isCurrentQuizDone ? 'Đã hoàn thành câu hỏi này' : 'Gửi đáp án'}
                          </button>

                          {quizFeedback && <p className="quiz-feedback">{quizFeedback}</p>}
                        </div>
                      )}

                      <div className="article-section">
                        <h3>Bài viết và thảo luận</h3>

                        <div className="quick-post-box">
                          <input
                            type="text"
                            placeholder="Tiêu đề bài viết..."
                            value={newPost.title}
                            onChange={e => setNewPost({ ...newPost, title: e.target.value })}
                          />
                          <textarea
                            placeholder="Viết bài chia sẻ hoặc ghi chép của cậu tại đây..." rows="3"
                            value={newPost.content}
                            onChange={e => setNewPost({ ...newPost, content: e.target.value })}
                          ></textarea>
                          <button onClick={() => handlePostSubmit(selectedCategory)} className="btn-post">
                            Đăng bài vào {selectedCategory}
                          </button>
                        </div>

                        <div className="mini-post-list">
                          {postsBySelectedCategory.length ? (
                            postsBySelectedCategory.map(post => (
                              <div key={post.id} className="post-card mini-card">
                                <h4>{post.title}</h4>
                                <p>{post.content}</p>
                                <span className="post-author">Viết bởi: {post.author}</span>
                              </div>
                            ))
                          ) : (
                            <p className="empty-posts">Chưa có bài viết nào trong mục này. Cậu là người mở đầu nhé.</p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'forum' && (
          <div className="forum-view">
            <div className="forum-layout">
              <div className="create-post-box">
                <h3>Tạo bài viết mới</h3>
                <input
                  type="text"
                  placeholder="Tiêu đề bài viết..."
                  value={newPost.title}
                  onChange={e => setNewPost({ ...newPost, title: e.target.value })}
                />
                <select
                  value={newPost.category}
                  onChange={e => setNewPost({ ...newPost, category: e.target.value })}
                >
                  {categories.map((cat, i) => <option key={i} value={cat}>{cat}</option>)}
                </select>
                <textarea
                  placeholder="Nội dung bạn muốn chia sẻ..." rows="4"
                  value={newPost.content}
                  onChange={e => setNewPost({ ...newPost, content: e.target.value })}
                ></textarea>
                <button onClick={() => handlePostSubmit()} className="btn-post">Đăng bài</button>
              </div>

              <div className="post-list">
                <div className="forum-head">
                  <h3>Tất cả chủ đề</h3>
                  <input
                    type="text"
                    className="forum-filter"
                    placeholder="Lọc theo từ khóa..."
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                  />
                </div>

                {paginatedForumPosts.length ? (
                  paginatedForumPosts.map(post => (
                    <div key={post.id} className="post-card">
                      <div className="post-header">
                        <span className="post-category">{post.category}</span>
                        <span className="post-author">Bởi: {post.author}</span>
                      </div>
                      <h4>{post.title}</h4>
                      <p>{post.content}</p>
                      <button
                        className="btn-report"
                        onClick={() =>
                          handleReportContent({
                            targetType: 'post',
                            targetId: post.id,
                            targetAuthor: post.author,
                            content: `${post.title}. ${post.content}`
                          })
                        }
                      >
                        Báo cáo bài viết
                      </button>

                      <div className="comment-block">
                        <h5>Bình luận ({(commentsByPost[post.id] || []).length})</h5>
                        <div className="comment-list">
                          {(commentsByPost[post.id] || []).length ? (
                            (commentsByPost[post.id] || []).map(comment => (
                              <div key={comment.id} className="comment-item">
                                <strong>{comment.author}:</strong> <span>{comment.text}</span>
                                <button
                                  className="btn-report"
                                  onClick={() =>
                                    handleReportContent({
                                      targetType: 'comment',
                                      targetId: comment.id,
                                      targetAuthor: comment.author,
                                      content: comment.text
                                    })
                                  }
                                >
                                  Báo cáo
                                </button>
                              </div>
                            ))
                          ) : (
                            <p className="empty-comment">Chưa có bình luận, cậu mở màn nhé.</p>
                          )}
                        </div>

                        <div className="comment-form">
                          <input
                            type="text"
                            placeholder="Viết bình luận của cậu..."
                            value={commentDrafts[post.id] || ''}
                            onChange={e =>
                              setCommentDrafts(prev => ({
                                ...prev,
                                [post.id]: e.target.value
                              }))
                            }
                          />
                          <button className="btn-post" onClick={() => handleAddComment(post.id)}>
                            Bình luận
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="post-card empty-state">
                    <h4>Không tìm thấy bài viết phù hợp</h4>
                    <p>Thử đổi từ khóa tìm kiếm hoặc đăng một chủ đề mới nhé.</p>
                  </div>
                )}

                {filteredForumPosts.length > 0 && (
                  <div className="forum-pagination">
                    <button
                      className="btn-login"
                      onClick={() => setForumPage(prev => Math.max(1, prev - 1))}
                      disabled={forumPage <= 1}
                    >
                      Trang trước
                    </button>
                    <span>Trang {forumPage}/{forumTotalPages}</span>
                    <button
                      className="btn-login"
                      onClick={() => setForumPage(prev => Math.min(forumTotalPages, prev + 1))}
                      disabled={forumPage >= forumTotalPages}
                    >
                      Trang sau
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'lms' && (
          <LifeSkillPlanner
            apiBaseUrl={API_BASE_URL}
            currentUser={currentUser}
            currentRole={currentRole}
          />
        )}

        {activeTab === 'manage' && currentRole === 'admin' && (
          <div className="forum-view">
            <div className="management-board">
              <div className="forum-head">
                <h3>Quản lý người dùng</h3>
                <div className="management-actions">
                  <button className="btn-post" onClick={fetchManagedUsers} disabled={isLoadingUsers}>
                    {isLoadingUsers ? 'Đang tải...' : 'Tải lại user'}
                  </button>
                  <button className="btn-post" onClick={fetchModerationReports} disabled={isLoadingReports}>
                    {isLoadingReports ? 'Đang tải...' : 'Tải lại report'}
                  </button>
                  <button className="btn-post" onClick={fetchDeletedPosts} disabled={isLoadingDeletedPosts}>
                    {isLoadingDeletedPosts ? 'Đang tải...' : 'Tải lại bài ẩn'}
                  </button>
                  <button className="btn-post" onClick={fetchDeletedComments} disabled={isLoadingDeletedComments}>
                    {isLoadingDeletedComments ? 'Đang tải...' : 'Tải lại bình luận ẩn'}
                  </button>
                </div>
              </div>

              <div className="management-card">
                <h4>Lọc nội dung bị ẩn theo lý do</h4>
                <div className="management-actions">
                  <select
                    value={deletedReasonFilter}
                    onChange={e => setDeletedReasonFilter(e.target.value)}
                  >
                    <option value="all">Tất cả</option>
                    <option value="ai_moderation">AI kiểm duyệt</option>
                    <option value="manual_delete">Xóa thủ công</option>
                    <option value="post_deleted">Bị ẩn theo bài viết</option>
                  </select>
                </div>
              </div>

              <div className="management-card">
                <h4>Admin thêm video YouTube theo danh mục</h4>
                <div className="video-admin-form">
                  <select
                    value={newVideoData.category}
                    onChange={e => setNewVideoData(prev => ({ ...prev, category: e.target.value }))}
                  >
                    {categories.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Dán link YouTube (watch, youtu.be, hoặc embed)"
                    value={newVideoData.url}
                    onChange={e => setNewVideoData(prev => ({ ...prev, url: e.target.value }))}
                  />
                  <button className="btn-post" onClick={handleAddVideo}>Thêm video</button>
                </div>
              </div>

              <div className="management-list">
                {managedUsers.length ? (
                  managedUsers.map(user => (
                    <div key={user.username} className="management-item">
                      <div>
                        <strong>{user.username}</strong>
                        <p>Vai trò hiện tại: {user.role}</p>
                        <p>Trạng thái: {user.status || 'active'}</p>
                        <p>Số lỗi bị bắt: {user.violationCount || 0}</p>
                      </div>

                      <div className="user-admin-actions">
                        <select
                          value={user.role}
                          onChange={e => handleRoleChange(user.username, e.target.value)}
                          disabled={user.username === currentUser}
                        >
                          <option value="user">user</option>
                          <option value="admin">admin</option>
                        </select>

                        <select
                          value={user.status || 'active'}
                          onChange={e => handleStatusChange(user.username, e.target.value)}
                          disabled={user.username === currentUser}
                        >
                          <option value="active">active</option>
                          <option value="suspended">suspended</option>
                          <option value="banned">banned</option>
                        </select>

                        <button
                          className="btn-danger"
                          onClick={() => handleDeleteUser(user.username)}
                          disabled={user.username === currentUser}
                        >
                          Xóa tài khoản
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="post-card empty-state">
                    <h4>Chưa có dữ liệu user</h4>
                    <p>Đăng nhập bằng tài khoản admin để tải danh sách.</p>
                  </div>
                )}
              </div>

              <div className="management-card">
                <h4>Lịch sử AI kiểm duyệt report</h4>
                <div className="management-actions">
                  <button
                    className="btn-danger"
                    onClick={handleClearModerationReports}
                    disabled={!moderationReports.length}
                  >
                    Xóa toàn bộ lịch sử
                  </button>
                </div>
                {moderationReports.length ? (
                  <div className="report-list">
                    {moderationReports.map(report => (
                      <div key={report._id} className="report-item">
                        <p>
                          <strong>{report.targetType}</strong> · {report.targetAuthor || 'Không rõ tác giả'} · {report.decision}
                        </p>
                        <p>Nội dung: {report.content}</p>
                        <p>Lý do: {report.reason || 'Không có'}</p>
                        <button className="btn-danger" onClick={() => handleDeleteModerationReport(report._id)}>
                          Xóa report này
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p>Chưa có report nào.</p>
                )}
              </div>

              <div className="management-card">
                <h4>Xóa nhanh bài viết đang hiển thị</h4>
                {forumPosts.length ? (
                  <div className="report-list">
                    {forumPosts.map(post => (
                      <div key={post.id} className="report-item">
                        <p>
                          <strong>{post.title}</strong> · {post.author} · {post.category}
                        </p>
                        <p>{post.content}</p>
                        <button className="btn-danger" onClick={() => handleAdminDeletePost(post)}>
                          Xóa bài viết này
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p>Không có bài viết nào để xóa.</p>
                )}
              </div>

              <div className="management-card">
                <h4>Bài viết đã bị ẩn (soft-delete)</h4>
                {deletedPosts.length ? (
                  <div className="report-list">
                    {deletedPosts.map(post => (
                      <div key={post._id} className="report-item">
                        <p>
                          <strong>{post.title}</strong> · {post.author} · {post.category}
                        </p>
                        <p>Nội dung: {post.content}</p>
                        <p>Lý do ẩn: {post.deletionReason || 'Không rõ'}</p>
                        <p>Ẩn bởi: {post.deletedBy || 'Không rõ'} · Lúc: {post.deletedAt ? new Date(post.deletedAt).toLocaleString('vi-VN') : 'Không rõ'}</p>
                        <div className="management-actions">
                          <button className="btn-post" onClick={() => handleRestorePost(post._id)}>
                            Khôi phục bài viết
                          </button>
                          <button className="btn-danger" onClick={() => handlePermanentDeletePost(post._id)}>
                            Xóa vĩnh viễn
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p>Chưa có bài nào bị ẩn.</p>
                )}
              </div>

              <div className="management-card">
                <h4>Bình luận đã bị ẩn (soft-delete)</h4>
                {deletedComments.length ? (
                  <div className="report-list">
                    {deletedComments.map(comment => (
                      <div key={comment._id} className="report-item">
                        <p>
                          <strong>{comment.author}</strong> · Post: {String(comment.postId)}
                        </p>
                        <p>Nội dung: {comment.text}</p>
                        <p>Lý do ẩn: {comment.deletionReason || 'Không rõ'}</p>
                        <p>Ẩn bởi: {comment.deletedBy || 'Không rõ'} · Lúc: {comment.deletedAt ? new Date(comment.deletedAt).toLocaleString('vi-VN') : 'Không rõ'}</p>
                        <div className="management-actions">
                          <button className="btn-post" onClick={() => handleRestoreComment(comment._id)}>
                            Khôi phục bình luận
                          </button>
                          <button className="btn-danger" onClick={() => handlePermanentDeleteComment(comment._id)}>
                            Xóa vĩnh viễn
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p>Chưa có bình luận nào bị ẩn.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {isChatOpen && (
        <div className="chat-container floating-chat">
          <div className="chat-header">
            <h3>Z-Mate Tư vấn</h3>
            <button className="chat-close" onClick={() => setIsChatOpen(false)}>×</button>
          </div>
          <div className="chat-box">
            {messages.map((msg, index) => (
              <div key={index} className={`message ${msg.sender}`}>
                <p>{msg.text}</p>
                {Array.isArray(msg.actions) && msg.actions.length > 0 && (
                  <div className="chat-actions">
                    {msg.actions.map(action => (
                      <button
                        key={`${index}-${action.id}`}
                        className="chat-action-btn"
                        onClick={() => handleChatAction(action.id)}
                      >
                        {action.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {isLoading && <p className="message bot">Z-Mate đang gõ...</p>}
          </div>
          <div className="input-area">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !isLoading && sendMessage()}
              placeholder="Hỏi Z-Mate..." 
            />
            <button onClick={sendMessage} className="btn-search" disabled={isLoading}>
              {isLoading ? '...' : 'Gửi'}
            </button>
          </div>
        </div>
      )}

      <button className="chat-toggle-btn" onClick={() => setIsChatOpen(!isChatOpen)}>
        {isChatOpen ? '−' : 'Chat'}
      </button>

      <footer className="site-footer">
        <p>© 2026 Z-Mate Hub. Xây dựng kỹ năng sống bằng chia sẻ và thực hành mỗi ngày.</p>
      </footer>
    </div>
  )
}

export default App
