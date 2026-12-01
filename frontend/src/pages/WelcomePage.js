import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiArrowUpRight, FiMapPin } from 'react-icons/fi';
import './WelcomePage.css';

export default function WelcomePage() {
  const navigate = useNavigate();
  return (
    <div className="welcome-page" id="home">
      <nav className="welcome-nav">
        <Link className="welcome-brand" to="/"><span>ST</span><strong>Smart Traffic</strong></Link>
        <div className="welcome-nav-links"><a href="#home">Home</a><a href="#about">About</a><button onClick={() => navigate('/login/user')}>Dashboard</button></div>
        <Link className="welcome-login-link" to="/login/user">Sign in <FiArrowUpRight /></Link>
      </nav>

      <section className="welcome-hero">
        <img className="welcome-hero-image" src="https://images.unsplash.com/photo-1449824913935-59a10b8d2000?auto=format&fit=crop&w=2400&q=85" alt="Urban road corridor at dusk" />
        <div className="welcome-hero-content">
          <p className="welcome-kicker"><FiMapPin /> BENGALURU · MANUALLY RECORDED ROAD VIDEOS</p>
          <h1>Smart Traffic Analysis and Vehicle Detection System</h1>
          <p className="welcome-subtitle">Real-Time Vehicle Detection and Traffic Monitoring Using CNN.</p>
          <p className="welcome-caveat">Analyses describe the time a video was recorded. They are not live traffic feeds.</p>
          <div className="welcome-actions"><button className="welcome-primary" onClick={() => navigate('/register')}>Get started <FiArrowUpRight /></button><button className="welcome-admin-link" onClick={() => navigate('/login/admin')}>Admin sign in</button></div>
        </div>
        <div className="welcome-image-credit">Bengaluru urban corridor · illustrative background</div>
      </section>

      <section className="welcome-about" id="about">
        <div className="about-label"><span>01</span><strong>ABOUT THE SYSTEM</strong></div>
        <div className="about-copy"><h2>Measurements from recorded journeys.</h2><p>Administrators upload manually recorded road videos. Vehicle detections, counts, and traffic summaries are saved with the recording date, time, direction, and location. Historical observations remain tied to their source video.</p><div className="about-meta"><span>DETECTION</span><strong>YOLO · optional trained CNN</strong><span>TRACKING</span><strong>ByteTrack</strong><span>GEOGRAPHY</span><strong>OpenStreetMap · OSRM</strong></div></div>
      </section>
      <footer className="welcome-footer"><span>SMART TRAFFIC ANALYSIS</span><span>Historical estimates · Not a live traffic service</span></footer>
    </div>
  );
}
