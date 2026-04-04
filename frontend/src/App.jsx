import { useCallback, useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import YouTube from 'react-youtube'
import './App.css'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV ? 'http://localhost:5000' : 'https://kns-1.onrender.com')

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

const categoryVideos = {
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
      text: 'Chào cậu! Mình là Z-Mate. Mình hỗ trợ kỹ năng sống, hướng dẫn dùng website và chỉ dẫn học tập nhé.'
    }
  ])
  const [isLoading, setIsLoading] = useState(false)

  const [forumPosts, setForumPosts] = useState(() => {
    const savedPosts = localStorage.getItem('zmate_forum_posts')
    return savedPosts ? JSON.parse(savedPosts) : defaultForumPosts
  })
  const [newPost, setNewPost] = useState({ title: '', content: '', category: 'Võ thuật' })
  const [commentsByPost, setCommentsByPost] = useState(() => {
    const savedComments = localStorage.getItem('zmate_post_comments')
    return savedComments ? JSON.parse(savedComments) : {}
  })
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

  useEffect(() => {
    localStorage.setItem('zmate_forum_posts', JSON.stringify(forumPosts))
  }, [forumPosts])

  useEffect(() => {
    localStorage.setItem('zmate_post_comments', JSON.stringify(commentsByPost))
  }, [commentsByPost])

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

  const sendMessage = async () => {
    if (!input.trim()) return

    const newMessages = [...messages, { sender: 'user', text: input }]
    setMessages(newMessages)
    setInput('')
    setIsLoading(true)

    try {
      const response = await axios.post(`${API_BASE_URL}/api/chat`, { message: input })
      setMessages([...newMessages, { sender: 'bot', text: response.data.reply }])
    } catch {
      setMessages([...newMessages, { sender: 'bot', text: 'Z-Mate buồn ngủ rồi, kết nối bị lỗi nha!' }])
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

  const handlePostSubmit = (overrideCategory = null) => {
    if (!ensureAuthenticated('đăng bài')) {
      return
    }

    if (!newPost.title.trim() || !newPost.content.trim()) {
      alert('Cậu điền đủ tiêu đề và nội dung nhé!')
      return
    }

    const postCategory = overrideCategory || newPost.category

    setForumPosts(prevPosts => [
      {
        id: Date.now(),
        author: currentUser,
        title: newPost.title.trim(),
        content: newPost.content.trim(),
        category: postCategory
      },
      ...prevPosts
    ])
    setNewPost({ title: '', content: '', category: categories[0] })
  }

  const handleAddComment = postId => {
    if (!ensureAuthenticated('bình luận')) {
      return
    }

    const draft = (commentDrafts[postId] || '').trim()
    if (!draft) {
      alert('Cậu nhập nội dung bình luận trước nhé!')
      return
    }

    setCommentsByPost(prev => ({
      ...prev,
      [postId]: [
        ...(prev[postId] || []),
        {
          id: Date.now(),
          author: currentUser,
          text: draft
        }
      ]
    }))

    setCommentDrafts(prev => ({
      ...prev,
      [postId]: ''
    }))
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
    if (activeTab === 'manage' && currentRole === 'admin') {
      fetchManagedUsers()
    }
  }, [activeTab, currentRole, fetchManagedUsers])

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
                          {(categoryVideos[selectedCategory] || []).map((url, index) => (
                            <div key={url} className="video-card">
                              <YouTube
                                videoId={getYouTubeVideoId(url)}
                                title={`Video bài giảng ${selectedCategory} ${index + 1}`}
                                className="video-frame-wrap"
                                iframeClassName="video-frame"
                                opts={{
                                  width: '100%',
                                  height: '220',
                                  playerVars: { modestbranding: 1, rel: 0 }
                                }}
                                onEnd={() => handleVideoEnded(selectedCategory, url, index)}
                              />
                              <p className="video-note">
                                {currentUser && watchedVideosByUser[currentUser]?.[`${selectedCategory}-${index}-${url}`]
                                  ? 'Đã xem hết video này và nhận +10 điểm.'
                                  : 'Hệ thống chỉ cộng điểm khi video chạy hết đến cuối (+10 điểm).'}
                              </p>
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

                {filteredForumPosts.length ? (
                  filteredForumPosts.map(post => (
                    <div key={post.id} className="post-card">
                      <div className="post-header">
                        <span className="post-category">{post.category}</span>
                        <span className="post-author">Bởi: {post.author}</span>
                      </div>
                      <h4>{post.title}</h4>
                      <p>{post.content}</p>

                      <div className="comment-block">
                        <h5>Bình luận ({(commentsByPost[post.id] || []).length})</h5>
                        <div className="comment-list">
                          {(commentsByPost[post.id] || []).length ? (
                            (commentsByPost[post.id] || []).map(comment => (
                              <div key={comment.id} className="comment-item">
                                <strong>{comment.author}:</strong> <span>{comment.text}</span>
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
              </div>
            </div>
          </div>
        )}

        {activeTab === 'manage' && currentRole === 'admin' && (
          <div className="forum-view">
            <div className="management-board">
              <div className="forum-head">
                <h3>Quản lý người dùng</h3>
                <button className="btn-post" onClick={fetchManagedUsers} disabled={isLoadingUsers}>
                  {isLoadingUsers ? 'Đang tải...' : 'Tải lại'}
                </button>
              </div>

              <div className="management-list">
                {managedUsers.length ? (
                  managedUsers.map(user => (
                    <div key={user.username} className="management-item">
                      <div>
                        <strong>{user.username}</strong>
                        <p>Vai trò hiện tại: {user.role}</p>
                      </div>

                      <select
                        value={user.role}
                        onChange={e => handleRoleChange(user.username, e.target.value)}
                        disabled={user.username === currentUser}
                      >
                        <option value="user">user</option>
                        <option value="admin">admin</option>
                      </select>
                    </div>
                  ))
                ) : (
                  <div className="post-card empty-state">
                    <h4>Chưa có dữ liệu user</h4>
                    <p>Đăng nhập bằng tài khoản admin để tải danh sách.</p>
                  </div>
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