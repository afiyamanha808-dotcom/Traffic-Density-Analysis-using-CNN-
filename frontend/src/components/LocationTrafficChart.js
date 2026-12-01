import React from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

function LocationTrafficChart({ locations = [] }) {
  const latest = {};

  locations.forEach((item) => {
    if (!item.location) return;

    const old = latest[item.location];
    if (!old || new Date(item.recorded_at) >= new Date(old.recorded_at)) {
      latest[item.location] = item;
    }
  });

  const dataList = Object.values(latest);

  const level = (density) => {
    const d = String(density || '').toUpperCase();
    if (d.includes('HIGH')) return 3;
    if (d.includes('MEDIUM')) return 2;
    if (d.includes('LOW')) return 1;
    return 0;
  };

  const data = {
    labels: dataList.map((item) => item.location),
    datasets: [{
      label: 'Traffic Level',
      data: dataList.map((item) => level(item.density)),
      backgroundColor: dataList.map((item) =>
        level(item.density) === 3 ? '#ef4444' :
        level(item.density) === 2 ? '#f59e0b' : '#22c55e'
      ),
      borderRadius: 6,
      barThickness: 35,
    }],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context) =>
            `Traffic: ${['N/A', 'LOW', 'MEDIUM', 'HIGH'][context.raw]}`,
        },
      },
    },
    scales: {
      y: {
        min: 0,
        max: 3,
        ticks: {
          stepSize: 1,
          callback: (value) => ['', 'LOW', 'MEDIUM', 'HIGH'][value] || '',
        },
        title: { display: true, text: 'Traffic Level' },
      },
      x: {
        title: { display: true, text: 'Location' },
      },
    },
  };

  return (
    <div>
      {dataList.length ? (
        <div style={{ height: 320 }}>
          <Bar data={data} options={options} />
        </div>
      ) : (
        <p>No recorded traffic data available yet.</p>
      )}
    </div>
  );
}

export default LocationTrafficChart;