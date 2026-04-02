import React, { useState } from 'react';
import './Chatbot.css'; // Giả sử bạn có file CSS để làm đẹp

export default function Chatbot() {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([
    { sender: 'bot', text: 'Chào cậu! Mình là Z-Mate. Cậu đang gặp khúc mắc gì về kỹ năng sống hay tâm lý không?' }
  ]);
  const [isLoading, setIsLoading] = useState(false);

  const sendMessage = async () => {
    if (!input.trim()) return;

    // Hiển thị tin nhắn của người dùng
    const newMessages = [...messages, { sender: 'user', text: input }];
    setMessages(newMessages);
    setInput('');
    setIsLoading(true);

    try {
      // Gọi API sang máy chủ Backend (port 5000)
      const response = await fetch('http://localhost:5000/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: input })
      });
      
      const data = await response.json();
      
      // Hiển thị câu trả lời của AI
      setMessages([...newMessages, { sender: 'bot', text: data.reply }]);
    } catch (error) {
      setMessages([...newMessages, { sender: 'bot', text: 'Lỗi kết nối rồi cậu ơi!' }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="chat-container" style={{ maxWidth: '400px', margin: '20px auto', border: '1px solid #ccc', borderRadius: '10px', padding: '10px' }}>
      <h3 style={{ textAlign: 'center' }}>Z-Mate Chatbot 🤖</h3>
      
      <div className="chat-box" style={{ height: '400px', overflowY: 'auto', marginBottom: '10px', backgroundColor: '#f9f9f9', padding: '10px' }}>
        {messages.map((msg, index) => (
          <div key={index} style={{ textAlign: msg.sender === 'user' ? 'right' : 'left', margin: '10px 0' }}>
            <span style={{ 
              backgroundColor: msg.sender === 'user' ? '#007bff' : '#e0e0e0', 
              color: msg.sender === 'user' ? 'white' : 'black',
              padding: '8px 15px', 
              borderRadius: '20px',
              display: 'inline-block',
              maxWidth: '80%'
            }}>
              {msg.text}
            </span>
          </div>
        ))}
        {isLoading && <div style={{ textAlign: 'left' }}><i>Z-Mate đang gõ...</i></div>}
      </div>

      <div style={{ display: 'flex' }}>
        <input 
          type="text" 
          value={input} 
          onChange={(e) => setInput(e.target.value)} 
          onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
          placeholder="Nhắn gì đó cho Z-Mate..." 
          style={{ flex: 1, padding: '10px', borderRadius: '5px', border: '1px solid #ccc' }}
        />
        <button onClick={sendMessage} style={{ marginLeft: '10px', padding: '10px 20px', cursor: 'pointer' }}>
          Gửi
        </button>
      </div>
    </div>
  );
}