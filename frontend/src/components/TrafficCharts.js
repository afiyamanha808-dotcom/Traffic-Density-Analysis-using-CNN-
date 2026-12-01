import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { VEHICLE_CATEGORIES } from '../services/trafficData';
import './TrafficCharts.css';

const COLORS = ['#287fb7', '#d89c39', '#31a77b', '#c95858', '#8a66af', '#2ca7b8', '#78899a'];

function dateKey(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

function buildChartData(analyses) {
  const totals = Object.fromEntries(VEHICLE_CATEGORIES.map((category) => [category, 0]));
  const available = new Set();
  const days = new Map();
  const weeks = new Map();
  const density = { LOW: 0, MEDIUM: 0, HIGH: 0 };

  analyses.forEach((analysis) => {
    const counts = analysis.vehicle_counts || {};
    VEHICLE_CATEGORIES.forEach((category) => {
      const count = counts[category];
      if (typeof count === 'number' && Number.isFinite(count)) {
        totals[category] += count;
        available.add(category);
      }
    });
    const day = dateKey(analysis.recorded_at || analysis.analysis_completed_at || analysis.created_at);
    if (day) {
      const total = typeof analysis.total_vehicles === 'number' ? analysis.total_vehicles : 0;
      days.set(day, (days.get(day) || 0) + total);
      const parsed = new Date(`${day}T00:00:00Z`);
      const mondayOffset = (parsed.getUTCDay() + 6) % 7;
      parsed.setUTCDate(parsed.getUTCDate() - mondayOffset);
      const week = parsed.toISOString().slice(0, 10);
      weeks.set(week, (weeks.get(week) || 0) + total);
    }
    if (analysis.density in density) density[analysis.density] += 1;
  });

  const vehicleData = VEHICLE_CATEGORIES
    .filter((category) => available.has(category))
    .map((category) => ({ name: category, value: totals[category] }));
  return {
    vehicleData,
    dailyData: [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, vehicles]) => ({ date, vehicles })),
    weeklyData: [...weeks.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([week, vehicles]) => ({ week, vehicles })),
    densityData: Object.entries(density).map(([name, value]) => ({ name, value })),
  };
}

function ChartPanel({ title, children, empty }) {
  return (
    <section className="traffic-chart-panel">
      <h3>{title}</h3>
      {empty ? <p className="chart-empty">No recorded analyses are available for this chart.</p> : children}
    </section>
  );
}

export default function TrafficCharts({ analyses = [] }) {
  const { vehicleData, dailyData, weeklyData, densityData } = buildChartData(analyses);
  const barData = vehicleData.filter((item) => ['Cars', 'Bikes/Motorcycles', 'Buses', 'Trucks'].includes(item.name));
  const supported = new Set(analyses.flatMap((analysis) => analysis.supported_categories || Object.entries(analysis.vehicle_counts || {}).filter(([, count]) => count !== null && count !== undefined).map(([category]) => category)));
  const unsupported = VEHICLE_CATEGORIES.filter((category) => analyses.length && !supported.has(category));
  const chartTooltip = { contentStyle: { borderColor: '#dce5ed', borderRadius: 4, fontSize: 10 } };

  return (
    <div className="traffic-charts-grid">
      <ChartPanel title="Vehicle distribution · recorded analyses" empty={!vehicleData.length}>
        <ResponsiveContainer width="100%" height={225}><PieChart><Pie data={vehicleData} dataKey="value" nameKey="name" outerRadius={78} label={({ name, value }) => `${name} ${value}`}>{vehicleData.map((item) => <Cell key={item.name} fill={COLORS[VEHICLE_CATEGORIES.indexOf(item.name)]} />)}</Pie><Tooltip {...chartTooltip} /><Legend wrapperStyle={{ fontSize: 9 }} /></PieChart></ResponsiveContainer>
      </ChartPanel>
      <ChartPanel title="Cars, bikes, buses & trucks" empty={!vehicleData.length}>
        <ResponsiveContainer width="100%" height={225}><BarChart data={barData} margin={{ top: 8, right: 4, left: -20, bottom: 4 }}><CartesianGrid vertical={false} stroke="#e8eef3" /><XAxis dataKey="name" tick={{ fontSize: 8 }} interval={0} /><YAxis allowDecimals={false} tick={{ fontSize: 9 }} /><Tooltip {...chartTooltip} /><Bar dataKey="value" name="Vehicles" radius={[3, 3, 0, 0]}>{barData.map((item) => <Cell key={item.name} fill={COLORS[VEHICLE_CATEGORIES.indexOf(item.name)]} />)}</Bar></BarChart></ResponsiveContainer>
      </ChartPanel>
      <ChartPanel title="Daily recorded trend" empty={!dailyData.length}>
        <ResponsiveContainer width="100%" height={210}><LineChart data={dailyData} margin={{ top: 8, right: 8, left: -20, bottom: 4 }}><CartesianGrid vertical={false} stroke="#e8eef3" /><XAxis dataKey="date" tick={{ fontSize: 8 }} /><YAxis allowDecimals={false} tick={{ fontSize: 9 }} /><Tooltip {...chartTooltip} /><Line type="monotone" dataKey="vehicles" stroke="#287fb7" strokeWidth={2} dot={{ r: 2 }} activeDot={{ r: 4 }} /></LineChart></ResponsiveContainer>
      </ChartPanel>
      <ChartPanel title="Weekly recorded trend" empty={!weeklyData.length}>
        <ResponsiveContainer width="100%" height={210}><AreaChart data={weeklyData} margin={{ top: 8, right: 8, left: -20, bottom: 4 }}><CartesianGrid vertical={false} stroke="#e8eef3" /><XAxis dataKey="week" tick={{ fontSize: 8 }} /><YAxis allowDecimals={false} tick={{ fontSize: 9 }} /><Tooltip {...chartTooltip} /><Area type="monotone" dataKey="vehicles" stroke="#399675" fill="#d7f0e5" strokeWidth={2} /></AreaChart></ResponsiveContainer>
      </ChartPanel>
      <ChartPanel title="Traffic density · analysis count" empty={!analyses.length}>
        <ResponsiveContainer width="100%" height={210}><PieChart><Pie data={densityData} dataKey="value" nameKey="name" innerRadius={52} outerRadius={78} paddingAngle={2}>{densityData.map((item) => <Cell key={item.name} fill={item.name === 'LOW' ? '#3da77c' : item.name === 'MEDIUM' ? '#d9a13f' : '#c95858'} />)}</Pie><Tooltip {...chartTooltip} /><Legend wrapperStyle={{ fontSize: 9 }} /></PieChart></ResponsiveContainer>
      </ChartPanel>
      <p className="chart-data-note">Charts use saved video analyses only. Unsupported categories are omitted, not counted as zero. {unsupported.length ? `Unavailable with the current model: ${unsupported.join(', ')}.` : ''}</p>
    </div>
  );
}
