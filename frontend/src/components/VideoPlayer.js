import React from 'react';
import { getVideoUrl } from '../services/api';
import './VideoPlayer.css';

function VideoPlayer({ filename }) {
  if (!filename) return null;

  const videoUrl = getVideoUrl(filename);

  return (
    <div className="video-player-card">
      <div className="video-wrapper">
        <video
          className="video-element"
          controls
          preload="metadata"
          src={videoUrl}
        >
          Your browser does not support the video tag.
        </video>
      </div>
    </div>
  );
}

export default VideoPlayer;
