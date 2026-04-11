import { useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import './LifeSkillPlanner.css'

const phaseOptions = [
  { value: 'initial', label: 'Đầu vào' },
  { value: 'periodic', label: 'Định kỳ' },
  { value: 'final', label: 'Cuối kỳ' }
]

const skillCatalog = [
  'Giao tiếp',
  'Ứng xử',
  'Quản lý cảm xúc',
  'Tự học',
  'Thuyết trình',
  'Tư duy logic'
]

const emptyStudentForm = {
  studentCode: '',
  fullName: '',
  className: '',
  gradeLevel: '',
  psychologyTraits: '',
  strengths: '',
  weaknesses: '',
  trainingGoals: '',
  socialSkills: '',
  learningSkills: ''
}

function LifeSkillPlanner({ apiBaseUrl, currentUser, currentRole }) {
  const [students, setStudents] = useState([])
  const [studentKeyword, setStudentKeyword] = useState('')
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [studentForm, setStudentForm] = useState(emptyStudentForm)
  const [assessments, setAssessments] = useState([])
  const [plans, setPlans] = useState([])
  const [activities, setActivities] = useState([])
  const [reportView, setReportView] = useState('class')
  const [reportData, setReportData] = useState([])
  const [monitoring, setMonitoring] = useState(null)
  const [isBusy, setIsBusy] = useState(false)

  const [assessmentForm, setAssessmentForm] = useState({
    phase: 'initial',
    summary: '',
    recommendedPath: '',
    scoreBySkill: skillCatalog.reduce((acc, skill) => ({ ...acc, [skill]: '' }), {})
  })

  const [planForm, setPlanForm] = useState({
    month: 1,
    topic: '',
    learningContent: '',
    practiceContent: '',
    evaluationCriteria: ''
  })

  const [activityForm, setActivityForm] = useState({
    className: '',
    topic: '',
    exchangePrompt: '',
    participationLevel: '',
    teacherComment: ''
  })

  const isAdmin = currentRole === 'admin'

  const authHeaders = useMemo(() => {
    if (!currentUser) {
      return {}
    }

    return {
      'x-user': currentUser,
      'x-admin-user': currentUser
    }
  }, [currentUser])

  const selectedStudent = useMemo(
    () => students.find(student => String(student._id) === String(selectedStudentId)) || null,
    [selectedStudentId, students]
  )

  const reloadStudents = async () => {
    if (!currentUser) {
      return
    }

    const response = await axios.get(`${apiBaseUrl}/api/lifeskill/students`, {
      params: { keyword: studentKeyword.trim() },
      headers: {
        'x-user': currentUser
      }
    })

    setStudents(response.data.students || [])
  }

  const reloadAssessments = async studentId => {
    if (!currentUser || !studentId) {
      setAssessments([])
      return
    }

    const response = await axios.get(`${apiBaseUrl}/api/lifeskill/assessments`, {
      params: { studentId },
      headers: {
        'x-user': currentUser
      }
    })

    setAssessments(response.data.assessments || [])
  }

  const reloadPlans = async studentId => {
    if (!currentUser || !studentId) {
      setPlans([])
      return
    }

    const response = await axios.get(`${apiBaseUrl}/api/lifeskill/training-plans`, {
      params: { studentId },
      headers: {
        'x-user': currentUser
      }
    })

    setPlans(response.data.plans || [])
  }

  const reloadActivities = async className => {
    if (!currentUser) {
      return
    }

    const response = await axios.get(`${apiBaseUrl}/api/lifeskill/group-activities`, {
      params: { className: className || '' },
      headers: {
        'x-user': currentUser
      }
    })

    setActivities(response.data.activities || [])
  }

  const reloadReports = async nextView => {
    if (!currentUser) {
      return
    }

    const response = await axios.get(`${apiBaseUrl}/api/lifeskill/reports`, {
      params: { view: nextView },
      headers: {
        'x-user': currentUser
      }
    })

    setReportData(response.data.report || [])
  }

  const reloadMonitoring = async studentId => {
    if (!currentUser || !studentId) {
      setMonitoring(null)
      return
    }

    const response = await axios.get(`${apiBaseUrl}/api/lifeskill/monitoring/${studentId}`, {
      headers: {
        'x-user': currentUser
      }
    })

    setMonitoring(response.data)
  }

  useEffect(() => {
    if (!currentUser) {
      return
    }

    const bootstrap = async () => {
      try {
        setIsBusy(true)
        await Promise.all([reloadStudents(), reloadReports(reportView), reloadActivities()])
      } catch (error) {
        alert(error.response?.data?.message || 'Không tải được module quản lý kỹ năng sống.')
      } finally {
        setIsBusy(false)
      }
    }

    bootstrap()
  }, [currentUser])

  useEffect(() => {
    if (!selectedStudent) {
      setStudentForm(emptyStudentForm)
      return
    }

    setStudentForm({
      studentCode: selectedStudent.studentCode || '',
      fullName: selectedStudent.fullName || '',
      className: selectedStudent.className || '',
      gradeLevel: selectedStudent.gradeLevel || '',
      psychologyTraits: selectedStudent.psychologyTraits || '',
      strengths: (selectedStudent.strengths || []).join(', '),
      weaknesses: (selectedStudent.weaknesses || []).join(', '),
      trainingGoals: (selectedStudent.trainingGoals || []).join(', '),
      socialSkills: (selectedStudent.socialSkills || []).join(', '),
      learningSkills: (selectedStudent.learningSkills || []).join(', ')
    })
  }, [selectedStudent])

  useEffect(() => {
    if (!selectedStudentId || !currentUser) {
      return
    }

    const loadDetail = async () => {
      try {
        await Promise.all([
          reloadAssessments(selectedStudentId),
          reloadPlans(selectedStudentId),
          reloadMonitoring(selectedStudentId)
        ])
      } catch (error) {
        alert(error.response?.data?.message || 'Không tải được dữ liệu tiến trình học sinh.')
      }
    }

    loadDetail()
  }, [selectedStudentId, currentUser])

  const handleSaveStudent = async () => {
    if (!isAdmin) {
      return
    }

    if (!studentForm.studentCode.trim() || !studentForm.fullName.trim() || !studentForm.className.trim() || !studentForm.gradeLevel.trim()) {
      alert('Cần điền đủ mã học sinh, họ tên, lớp và khối.')
      return
    }

    const payload = {
      ...studentForm,
      studentCode: studentForm.studentCode.trim(),
      fullName: studentForm.fullName.trim(),
      className: studentForm.className.trim(),
      gradeLevel: studentForm.gradeLevel.trim()
    }

    try {
      if (selectedStudentId) {
        await axios.patch(`${apiBaseUrl}/api/lifeskill/students/${selectedStudentId}`, payload, {
          headers: authHeaders
        })
      } else {
        await axios.post(`${apiBaseUrl}/api/lifeskill/students`, payload, {
          headers: authHeaders
        })
      }

      alert('Đã lưu hồ sơ học sinh.')
      await reloadStudents()
    } catch (error) {
      alert(error.response?.data?.message || 'Không lưu được hồ sơ học sinh.')
    }
  }

  const handleCreateAssessment = async () => {
    if (!isAdmin || !selectedStudentId) {
      return
    }

    const skillScores = Object.entries(assessmentForm.scoreBySkill)
      .map(([skill, score]) => ({ skill, score: Number(score) }))
      .filter(row => Number.isFinite(row.score) && row.score >= 0)

    if (!skillScores.length) {
      alert('Nhập ít nhất một điểm kỹ năng để lưu đánh giá.')
      return
    }

    try {
      await axios.post(
        `${apiBaseUrl}/api/lifeskill/assessments`,
        {
          studentId: selectedStudentId,
          phase: assessmentForm.phase,
          skillScores,
          summary: assessmentForm.summary,
          recommendedPath: assessmentForm.recommendedPath
        },
        {
          headers: authHeaders
        }
      )

      alert('Đã lưu bản đánh giá.')
      await Promise.all([reloadAssessments(selectedStudentId), reloadMonitoring(selectedStudentId), reloadReports(reportView)])
    } catch (error) {
      alert(error.response?.data?.message || 'Không tạo được bản đánh giá.')
    }
  }

  const handleCreatePlan = async () => {
    if (!isAdmin || !selectedStudentId) {
      return
    }

    if (!planForm.topic.trim()) {
      alert('Chủ đề đào tạo không được để trống.')
      return
    }

    try {
      await axios.post(
        `${apiBaseUrl}/api/lifeskill/training-plans`,
        {
          studentId: selectedStudentId,
          ...planForm
        },
        {
          headers: authHeaders
        }
      )

      alert('Đã tạo kế hoạch đào tạo.')
      setPlanForm({
        month: 1,
        topic: '',
        learningContent: '',
        practiceContent: '',
        evaluationCriteria: ''
      })
      await Promise.all([reloadPlans(selectedStudentId), reloadMonitoring(selectedStudentId)])
    } catch (error) {
      alert(error.response?.data?.message || 'Không tạo được kế hoạch đào tạo.')
    }
  }

  const handleCreateActivity = async () => {
    if (!isAdmin) {
      return
    }

    if (!activityForm.className.trim() || !activityForm.topic.trim()) {
      alert('Cần nhập lớp và chủ đề hoạt động nhóm.')
      return
    }

    try {
      await axios.post(`${apiBaseUrl}/api/lifeskill/group-activities`, activityForm, {
        headers: authHeaders
      })

      alert('Đã lưu hoạt động nhóm.')
      setActivityForm({
        className: '',
        topic: '',
        exchangePrompt: '',
        participationLevel: '',
        teacherComment: ''
      })
      await reloadActivities(selectedStudent?.className)
    } catch (error) {
      alert(error.response?.data?.message || 'Không lưu được hoạt động nhóm.')
    }
  }

  const handleRefreshReports = async nextView => {
    try {
      setReportView(nextView)
      await reloadReports(nextView)
    } catch (error) {
      alert(error.response?.data?.message || 'Không tải được báo cáo.')
    }
  }

  if (!currentUser) {
    return (
      <div className="lifeskill-board">
        <h2>Quản lý nâng cao kỹ năng sống</h2>
        <p>Đăng nhập để theo dõi lộ trình và báo cáo kỹ năng của học sinh.</p>
      </div>
    )
  }

  return (
    <div className="lifeskill-board">
      <div className="lifeskill-header">
        <h2>Quản lý nâng cao kỹ năng sống học sinh</h2>
        <button className="btn-login" onClick={reloadStudents} disabled={isBusy}>
          {isBusy ? 'Đang tải...' : 'Làm mới dữ liệu'}
        </button>
      </div>

      <div className="lifeskill-grid">
        <section className="lifeskill-card">
          <h3>Hồ sơ học sinh và mục tiêu rèn luyện</h3>
          <div className="lifeskill-tools">
            <input
              type="text"
              placeholder="Tìm học sinh theo tên, mã, lớp"
              value={studentKeyword}
              onChange={e => setStudentKeyword(e.target.value)}
            />
            <button className="btn-post" onClick={reloadStudents}>Tìm</button>
          </div>

          <div className="student-list">
            {students.map(student => (
              <button
                key={student._id}
                className={`student-item ${String(student._id) === String(selectedStudentId) ? 'active' : ''}`}
                onClick={() => setSelectedStudentId(student._id)}
              >
                <strong>{student.fullName}</strong>
                <span>{student.studentCode} · {student.className}</span>
              </button>
            ))}
            {!students.length && <p>Chưa có hồ sơ học sinh nào.</p>}
          </div>

          {isAdmin && (
            <div className="lifeskill-form-grid">
              <input placeholder="Mã học sinh" value={studentForm.studentCode} onChange={e => setStudentForm(prev => ({ ...prev, studentCode: e.target.value }))} disabled={Boolean(selectedStudentId)} />
              <input placeholder="Họ tên" value={studentForm.fullName} onChange={e => setStudentForm(prev => ({ ...prev, fullName: e.target.value }))} />
              <input placeholder="Lớp" value={studentForm.className} onChange={e => setStudentForm(prev => ({ ...prev, className: e.target.value }))} />
              <input placeholder="Khối" value={studentForm.gradeLevel} onChange={e => setStudentForm(prev => ({ ...prev, gradeLevel: e.target.value }))} />
              <textarea placeholder="Đặc điểm tâm lý" value={studentForm.psychologyTraits} onChange={e => setStudentForm(prev => ({ ...prev, psychologyTraits: e.target.value }))} rows="2" />
              <textarea placeholder="Điểm mạnh (phân tách bằng dấu phẩy)" value={studentForm.strengths} onChange={e => setStudentForm(prev => ({ ...prev, strengths: e.target.value }))} rows="2" />
              <textarea placeholder="Điểm yếu (phân tách bằng dấu phẩy)" value={studentForm.weaknesses} onChange={e => setStudentForm(prev => ({ ...prev, weaknesses: e.target.value }))} rows="2" />
              <textarea placeholder="Mục tiêu rèn luyện" value={studentForm.trainingGoals} onChange={e => setStudentForm(prev => ({ ...prev, trainingGoals: e.target.value }))} rows="2" />
              <textarea placeholder="Kỹ năng xã hội" value={studentForm.socialSkills} onChange={e => setStudentForm(prev => ({ ...prev, socialSkills: e.target.value }))} rows="2" />
              <textarea placeholder="Kỹ năng học tập" value={studentForm.learningSkills} onChange={e => setStudentForm(prev => ({ ...prev, learningSkills: e.target.value }))} rows="2" />
              <div className="lifeskill-actions">
                <button className="btn-post" onClick={handleSaveStudent}>{selectedStudentId ? 'Cập nhật hồ sơ' : 'Tạo hồ sơ'}</button>
                <button
                  className="btn-login"
                  onClick={() => {
                    setSelectedStudentId('')
                    setStudentForm(emptyStudentForm)
                  }}
                >
                  Tạo mới
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="lifeskill-card">
          <h3>Đánh giá đầu vào, định kỳ, cuối kỳ</h3>
          {selectedStudent ? (
            <>
              <p className="note-text">Học sinh đang chọn: {selectedStudent.fullName}</p>
              {isAdmin && (
                <div className="lifeskill-form-grid">
                  <select value={assessmentForm.phase} onChange={e => setAssessmentForm(prev => ({ ...prev, phase: e.target.value }))}>
                    {phaseOptions.map(option => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                  {skillCatalog.map(skill => (
                    <input
                      key={skill}
                      type="number"
                      min="0"
                      max="10"
                      step="0.1"
                      placeholder={`Điểm ${skill}`}
                      value={assessmentForm.scoreBySkill[skill]}
                      onChange={e =>
                        setAssessmentForm(prev => ({
                          ...prev,
                          scoreBySkill: {
                            ...prev.scoreBySkill,
                            [skill]: e.target.value
                          }
                        }))
                      }
                    />
                  ))}
                  <textarea placeholder="Nhận xét" rows="2" value={assessmentForm.summary} onChange={e => setAssessmentForm(prev => ({ ...prev, summary: e.target.value }))} />
                  <textarea placeholder="Đề xuất lộ trình" rows="2" value={assessmentForm.recommendedPath} onChange={e => setAssessmentForm(prev => ({ ...prev, recommendedPath: e.target.value }))} />
                  <button className="btn-post" onClick={handleCreateAssessment}>Lưu đánh giá</button>
                </div>
              )}

              <div className="timeline-list">
                {assessments.map(item => (
                  <div key={item._id} className="timeline-item">
                    <p><strong>{phaseOptions.find(p => p.value === item.phase)?.label || item.phase}</strong> · {new Date(item.createdAt).toLocaleDateString('vi-VN')}</p>
                    <p>{(item.skillScores || []).map(score => `${score.skill}: ${score.score}`).join(' | ') || 'Không có điểm'}</p>
                    <p>{item.summary || 'Không có nhận xét'}</p>
                  </div>
                ))}
                {!assessments.length && <p>Chưa có dữ liệu đánh giá.</p>}
              </div>
            </>
          ) : (
            <p>Chọn một học sinh để xem và nhập đánh giá.</p>
          )}
        </section>

        <section className="lifeskill-card">
          <h3>Kế hoạch đào tạo theo tháng</h3>
          {selectedStudent ? (
            <>
              {isAdmin && (
                <div className="lifeskill-form-grid">
                  <input type="number" min="1" max="12" value={planForm.month} onChange={e => setPlanForm(prev => ({ ...prev, month: Number(e.target.value) }))} />
                  <input placeholder="Chủ đề tháng" value={planForm.topic} onChange={e => setPlanForm(prev => ({ ...prev, topic: e.target.value }))} />
                  <textarea placeholder="Nội dung học" rows="2" value={planForm.learningContent} onChange={e => setPlanForm(prev => ({ ...prev, learningContent: e.target.value }))} />
                  <textarea placeholder="Nội dung thực hành" rows="2" value={planForm.practiceContent} onChange={e => setPlanForm(prev => ({ ...prev, practiceContent: e.target.value }))} />
                  <textarea placeholder="Tiêu chí đánh giá" rows="2" value={planForm.evaluationCriteria} onChange={e => setPlanForm(prev => ({ ...prev, evaluationCriteria: e.target.value }))} />
                  <button className="btn-post" onClick={handleCreatePlan}>Tạo kế hoạch</button>
                </div>
              )}
              <div className="timeline-list">
                {plans.map(plan => (
                  <div key={plan._id} className="timeline-item">
                    <p><strong>Tháng {plan.month}</strong> · {plan.topic}</p>
                    <p>Học: {plan.learningContent || 'Chưa nhập'}</p>
                    <p>Thực hành: {plan.practiceContent || 'Chưa nhập'}</p>
                    <p>Đánh giá: {plan.evaluationCriteria || 'Chưa nhập'}</p>
                  </div>
                ))}
                {!plans.length && <p>Chưa có kế hoạch đào tạo.</p>}
              </div>
            </>
          ) : (
            <p>Chọn học sinh để tạo kế hoạch đào tạo.</p>
          )}
        </section>

        <section className="lifeskill-card">
          <h3>Quản lý hoạt động nhóm và nhận xét giáo viên</h3>
          {isAdmin && (
            <div className="lifeskill-form-grid">
              <input placeholder="Lớp" value={activityForm.className} onChange={e => setActivityForm(prev => ({ ...prev, className: e.target.value }))} />
              <input placeholder="Chủ đề hoạt động" value={activityForm.topic} onChange={e => setActivityForm(prev => ({ ...prev, topic: e.target.value }))} />
              <textarea placeholder="Câu hỏi trao đổi" rows="2" value={activityForm.exchangePrompt} onChange={e => setActivityForm(prev => ({ ...prev, exchangePrompt: e.target.value }))} />
              <textarea placeholder="Mức độ tham gia" rows="2" value={activityForm.participationLevel} onChange={e => setActivityForm(prev => ({ ...prev, participationLevel: e.target.value }))} />
              <textarea placeholder="Nhận xét giáo viên" rows="2" value={activityForm.teacherComment} onChange={e => setActivityForm(prev => ({ ...prev, teacherComment: e.target.value }))} />
              <button className="btn-post" onClick={handleCreateActivity}>Lưu hoạt động</button>
            </div>
          )}

          <div className="timeline-list">
            {activities.map(activity => (
              <div key={activity._id} className="timeline-item">
                <p><strong>{activity.className}</strong> · {activity.topic}</p>
                <p>Trao đổi: {activity.exchangePrompt || 'Chưa có'}</p>
                <p>Mức độ: {activity.participationLevel || 'Chưa có'}</p>
                <p>GV nhận xét: {activity.teacherComment || 'Chưa có'}</p>
              </div>
            ))}
            {!activities.length && <p>Chưa có hoạt động nhóm.</p>}
          </div>
        </section>

        <section className="lifeskill-card">
          <h3>Báo cáo monitoring</h3>
          <div className="lifeskill-actions">
            <button className="btn-login" onClick={() => handleRefreshReports('class')}>Theo lớp</button>
            <button className="btn-login" onClick={() => handleRefreshReports('student')}>Theo học sinh</button>
            <button className="btn-login" onClick={() => handleRefreshReports('skill')}>Theo kỹ năng</button>
          </div>

          <div className="timeline-list">
            {reportView === 'class' && reportData.map(row => (
              <div key={row.className} className="timeline-item">
                <p><strong>{row.className}</strong></p>
                <p>Số học sinh: {row.students}</p>
                <p>Điểm trung bình: {row.average}</p>
              </div>
            ))}

            {reportView === 'student' && reportData.map(row => (
              <div key={row.studentId} className="timeline-item">
                <p><strong>{row.fullName}</strong> · {row.studentCode}</p>
                <p>Lớp: {row.className}</p>
                <p>Điểm TB: {row.avgScore}</p>
                <p>Đợt gần nhất: {row.latestPhase}</p>
              </div>
            ))}

            {reportView === 'skill' && reportData.map(row => (
              <div key={row.skill} className="timeline-item">
                <p><strong>{row.skill}</strong></p>
                <p>Điểm TB: {row.average}</p>
                <p>Số lượt đánh giá: {row.count}</p>
              </div>
            ))}

            {!reportData.length && <p>Chưa có dữ liệu báo cáo.</p>}
          </div>
        </section>

        <section className="lifeskill-card">
          <h3>Theo dõi phụ huynh và giáo viên</h3>
          {monitoring ? (
            <>
              <p className="note-text">Khuyến nghị trọng tâm: {(monitoring.recommendedFocus || []).join(', ') || 'Chưa có'}</p>
              <div className="timeline-list">
                {(monitoring.averageBySkill || []).map(item => (
                  <div key={item.skill} className="timeline-item">
                    <p><strong>{item.skill}</strong></p>
                    <p>Điểm trung bình: {item.average}</p>
                  </div>
                ))}
                {!monitoring.averageBySkill?.length && <p>Chưa có thống kê kỹ năng.</p>}
              </div>
            </>
          ) : (
            <p>Chọn học sinh để xem dữ liệu theo dõi.</p>
          )}
        </section>
      </div>
    </div>
  )
}

export default LifeSkillPlanner
