import React from 'react';
import {
  Chart as ChartJS,
  ArcElement,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  Legend,
} from 'chart.js';
import { Doughnut, Bar } from 'react-chartjs-2';
import './Charts.css';

ChartJS.register(ArcElement, CategoryScale, LinearScale, BarElement, Tooltip, Legend);

const VEHICLE_COLORS = {
  Car: '#62a9ff',
  Motorcycle: '#e8ab4b',
  Bus: '#49c99a',
  Truck: '#e76767',
  Bicycle: '#54c4d5',
};

function Charts({ results }) {
  if (!results || !results.vehicle_counts) return null;

  const { vehicle_counts, total_vehicles } = results;
  const labels = Object.keys(vehicle_counts);
  const data = Object.values(vehicle_counts);
  const colors = labels.map((l) => VEHICLE_COLORS[l] || '#94a3b8');

  const doughnutData = {
    labels,
    datasets: [
      {
        data,
        backgroundColor: colors,
        borderColor: colors.map((c) => c + '88'),
        borderWidth: 2,
        hoverOffset: 8,
      },
    ],
  };

  const doughnutOptions = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '65%',
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          color: '#94a3b8',
          padding: 16,
          usePointStyle: true,
          pointStyleWidth: 10,
          font: { family: 'IBM Plex Sans', size: 12 },
        },
      },
      tooltip: {
        backgroundColor: '#1e293b',
        titleColor: '#f1f5f9',
        bodyColor: '#94a3b8',
        borderColor: '#334155',
        borderWidth: 1,
        padding: 12,
        callbacks: {
          label: function (ctx) {
            const pct = total_vehicles > 0
              ? ((ctx.raw / total_vehicles) * 100).toFixed(1)
              : 0;
            return `${ctx.label}: ${ctx.raw} (${pct}%)`;
          },
        },
      },
    },
  };

  const barData = {
    labels,
    datasets: [
      {
        label: 'Vehicle Count',
        data,
        backgroundColor: colors.map((c) => c + 'cc'),
        borderColor: colors,
        borderWidth: 1,
        borderRadius: 6,
        barPercentage: 0.6,
      },
    ],
  };

  const barOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#1e293b',
        titleColor: '#f1f5f9',
        bodyColor: '#94a3b8',
        borderColor: '#334155',
        borderWidth: 1,
        padding: 12,
      },
    },
    scales: {
      x: {
        ticks: { color: '#91a4b9', font: { family: 'IBM Plex Sans', size: 11 } },
        grid: { display: false },
        border: { color: '#1e2a5a' },
      },
      y: {
        ticks: { color: '#91a4b9', font: { family: 'IBM Plex Sans', size: 11 }, stepSize: 1 },
        grid: { color: 'rgba(59, 130, 246, 0.06)' },
        border: { display: false },
        beginAtZero: true,
      },
    },
  };

  // Compute percentages for the table
  const percentages = labels.map((l) => ({
    type: l,
    count: vehicle_counts[l],
    pct: total_vehicles > 0 ? ((vehicle_counts[l] / total_vehicles) * 100).toFixed(1) : '0.0',
    color: VEHICLE_COLORS[l],
  }));

  return (
    <div className="charts-section">
      <div className="charts-row">
        <div className="chart-card">
          <h3 className="chart-title">Vehicle Distribution</h3>
          <div className="chart-container doughnut-wrap">
            <Doughnut data={doughnutData} options={doughnutOptions} />
          </div>
        </div>

        <div className="chart-card">
          <h3 className="chart-title">Vehicle Counts by Category</h3>
          <div className="chart-container bar-wrap">
            <Bar data={barData} options={barOptions} />
          </div>
        </div>
      </div>

      {/* Percentage breakdown table */}
      <div className="chart-card percentage-card">
        <h3 className="chart-title">Classification Breakdown</h3>
        <div className="percentage-table">
          {percentages.map((p) => (
            <div key={p.type} className="percentage-row">
              <div className="pct-label">
                <span className="pct-dot" style={{ background: p.color }} />
                <span>{p.type}</span>
              </div>
              <div className="pct-bar-wrap">
                <div
                  className="pct-bar-fill"
                  style={{ width: `${p.pct}%`, background: p.color }}
                />
              </div>
              <span className="pct-value">{p.count} ({p.pct}%)</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default Charts;
