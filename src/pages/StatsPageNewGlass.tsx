import React, { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { localeTag } from '../i18n';
import { Card, Typography, Box, Grid, Slider } from '@mui/material';
import { ACTIVITY_COLORS, drinkColorOf } from '../components/common/activityDisplay';
import { drinkKindOf } from '../utils/drinks';
import { ChartIcon as ShowChartIcon, InfoIcon } from '../components/common/icons';
import { Activity } from '../types';
import { firestore } from '../firebase/firestore';
import { getCurrentUser } from '../firebase/auth';
import { useBaby } from '../contexts/BabyContext';
import GrowthChart from '../components/common/GrowthChart';
import { calculateSleepAnalytics } from '../utils/sleepStats';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Area, AreaChart } from 'recharts';
import PageHeader from '../components/common/PageHeader';

interface FilterType {
    period: 'day' | 'week' | 'month' | 'range';
    startDate: Date;
    endDate: Date;
    count?: number; // number of days/weeks/months to show (for non-range periods)
}

interface ChartData {
    date: string;
    label: string;
    feeding: number;
    milk: number;     // Add milk count
    solid: number;    // Add solid count
    feedingAmount: number;
    solidAmount: number; // Add solid amount
    // Drinks other than milk (ml), kept apart from feedingAmount (milk only).
    juiceAmount: number;
    r1Amount: number;
    otherDrinkAmount: number;
    diaper: number;
    urine: number;
    stool: number;
    sleep: number;
    weight?: number;
    height?: number;
    temperature?: number;
}

// One stacked bar per drink other than milk.
const DRINK_SERIES = [
    { kind: 'juice', dataKey: 'juiceAmount' },
    { kind: 'r1', dataKey: 'r1Amount' },
    { kind: 'other', dataKey: 'otherDrinkAmount' }
] as const;

const StatsPage: React.FC = () => {
    const [currentUser, setCurrentUser] = useState<any>(null);
    const [activities, setActivities] = useState<Activity[]>([]);
    const [loading, setLoading] = useState(true);
    const { baby } = useBaby();
    const { t } = useTranslation();
    const locale = localeTag();
    
    // Filter states
    const [filter, setFilter] = useState<FilterType>({
        period: 'day',
        startDate: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
        endDate: new Date()
        ,count: 7
    });

    // Chart visibility states for multi-line chart
    const [chartVisibility, setChartVisibility] = useState({
        milk: true,
        solid: true,
        diaper: true,
        urine: true,
        stool: true
    });

    // Get current user when component mounts
    useEffect(() => {
        const user = getCurrentUser();
        setCurrentUser(user);
    }, []);

    // Load activities from Firebase
    useEffect(() => {
        const loadActivities = async () => {
            if (currentUser?.uid) {
                try {
                    setLoading(true);
                    // One baby per account: every activity under users/{uid} belongs to it,
                    // whatever babyId an older writer stored.
                    setActivities(await firestore.getActivities(currentUser.uid));
                } catch (error) {
                    // Error loading activities - silently fail in production
                } finally {
                    setLoading(false);
                }
            }
        };

        loadActivities();
    }, [currentUser, baby?.id]);

    // Get period label
    const getPeriodLabel = () => {
        const birthDate = baby?.birthDate ? new Date(baby.birthDate) : null;
        const today = new Date();
        
        switch (filter.period) {
            case 'day':
                {
                    const desired = filter.count || 7;
                    if (birthDate) {
                        const daysSinceBirth = Math.floor((today.getTime() - birthDate.getTime()) / (1000 * 60 * 60 * 24)) + 1;
                        const daysToShow = Math.min(desired, daysSinceBirth);
                        return t('stats.period.days', { count: daysToShow });
                    }
                    return t('stats.period.days', { count: desired });
                }
            case 'week':
                {
                    const desired = filter.count || 4;
                    if (birthDate) {
                        const weeksSinceBirth = Math.floor((today.getTime() - birthDate.getTime()) / (1000 * 60 * 60 * 24 * 7)) + 1;
                        const weeksToShow = Math.min(desired, weeksSinceBirth);
                        return t('stats.period.weeks', { count: weeksToShow });
                    }
                    return t('stats.period.weeks', { count: desired });
                }
            case 'month':
                {
                    const desired = filter.count || 12;
                    if (birthDate) {
                        const monthsSinceBirth = Math.floor((today.getTime() - birthDate.getTime()) / (1000 * 60 * 60 * 24 * 30)) + 1;
                        const monthsToShow = Math.min(desired, monthsSinceBirth);
                        return t('stats.period.months', { count: monthsToShow });
                    }
                    return t('stats.period.months', { count: desired });
                }
            case 'range':
                return t('stats.period.custom');
            default:
                return '';
        }
    };

    // Process data for charts
    const chartData = useMemo(() => {
        const data: ChartData[] = [];
        const today = new Date();
        const birthDate = baby?.birthDate ? new Date(baby.birthDate) : null;
        
        if (filter.period === 'day') {
            // Last N days (but not before birth date)
            let daysToShow = filter.count || 7;
            
            if (birthDate) {
                const daysSinceBirth = Math.floor((today.getTime() - birthDate.getTime()) / (1000 * 60 * 60 * 24)) + 1;
                daysToShow = Math.min(daysToShow, daysSinceBirth);
            }
            
            for (let i = daysToShow - 1; i >= 0; i--) {
                const dateStart = new Date(today);
                dateStart.setDate(dateStart.getDate() - i);
                dateStart.setHours(0, 0, 0, 0);
                
                // Skip if before birth date
                if (birthDate && dateStart < birthDate) continue;
                
                const dateEnd = new Date(dateStart);
                dateEnd.setHours(23, 59, 59, 999);
                
                const label = dateStart.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
                
                // Filter and process activities - Use date comparison instead of timestamp to avoid timezone issues
                const periodActivities = activities.filter(activity => {
                    const activityDate = new Date(activity.timestamp);
                    return activityDate.getFullYear() === dateStart.getFullYear() &&
                           activityDate.getMonth() === dateStart.getMonth() &&
                           activityDate.getDate() === dateStart.getDate();
                });
                
                const daySummary = periodActivities.reduce((acc, activity) => {
                    const activityType = activity.type as string;
                    const details = activity.details as any;
                    switch (activityType) {
                        case 'feeding':
                            acc.feeding += 1;
                            if (details.foodType === 'solid') {
                                acc.solid += 1;
                                acc.solidAmount += details.amount || 0;
                            } else {
                                acc.milk += 1;
                                acc.feedingAmount += details.amount || 0;
                            }
                            break;
                        case 'juice': {
                            const ml = Number(details?.amount) || 0;
                            const kind = drinkKindOf(details);
                            if (kind === 'r1') acc.r1Amount += ml;
                            else if (kind === 'other') acc.otherDrinkAmount += ml;
                            else acc.juiceAmount += ml;
                            break;
                        }
                        case 'diaper':
                        case 'diaperChange':
                            acc.diaper += 1;
                            if (details?.isUrine) acc.urine += 1;
                            // Count stool ONLY if isStool is explicitly true
                            if (details?.isStool === true) acc.stool += 1;
                            break;
                        case 'sleep':
                            acc.sleep += details.duration || 0;
                            break;
                        case 'measurement':
                            if (details.weight) acc.weight = details.weight;
                            if (details.height) acc.height = details.height;
                            if (details.temperature) acc.temperature = details.temperature;
                            break;
                        default:
                            break;
                    }
                    return acc;
                }, {
                    date: label,
                    label: label,
                    feeding: 0,
                    milk: 0,
                    solid: 0,
                    feedingAmount: 0,
                    solidAmount: 0,
                    juiceAmount: 0,
                    r1Amount: 0,
                    otherDrinkAmount: 0,
                    diaper: 0,
                    urine: 0,
                    stool: 0,
                    sleep: 0,
                    weight: undefined,
                    height: undefined,
                    temperature: undefined
                } as ChartData);
                
                data.push(daySummary);
            }
        } else if (filter.period === 'week') {
            // Last N weeks (but not before birth date)
            let weeksToShow = filter.count || 4;
            
            if (birthDate) {
                const weeksSinceBirth = Math.floor((today.getTime() - birthDate.getTime()) / (1000 * 60 * 60 * 24 * 7)) + 1;
                weeksToShow = Math.min(weeksToShow, weeksSinceBirth);
            }
            
            for (let i = weeksToShow - 1; i >= 0; i--) {
                const dateStart = new Date(today);
                dateStart.setDate(dateStart.getDate() - (7 * i + 6));
                dateStart.setHours(0, 0, 0, 0);
                
                // Skip if week starts before birth date
                if (birthDate && dateStart < birthDate) {
                    if (birthDate) dateStart.setTime(birthDate.getTime());
                }
                
                const dateEnd = new Date(dateStart);
                dateEnd.setDate(dateEnd.getDate() + 6);
                dateEnd.setHours(23, 59, 59, 999);
                
                const label = t('stats.weekLabel', { n: weeksToShow - i });
                
                // Filter and process activities
                const periodActivities = activities.filter(activity => {
                    const activityDate = new Date(activity.timestamp);
                    return activityDate >= dateStart && activityDate <= dateEnd;
                });
                
                const weekSummary = periodActivities.reduce((acc, activity) => {
                    const activityType = activity.type as string;
                    const details = activity.details as any;
                    switch (activityType) {
                        case 'feeding':
                            acc.feeding += 1;
                            if (details.foodType === 'solid') {
                                acc.solid += 1;
                                acc.solidAmount += details.amount || 0;
                            } else {
                                acc.milk += 1;
                                acc.feedingAmount += details.amount || 0;
                            }
                            break;
                        case 'juice': {
                            const ml = Number(details?.amount) || 0;
                            const kind = drinkKindOf(details);
                            if (kind === 'r1') acc.r1Amount += ml;
                            else if (kind === 'other') acc.otherDrinkAmount += ml;
                            else acc.juiceAmount += ml;
                            break;
                        }
                        case 'diaper':
                        case 'diaperChange':
                            acc.diaper += 1;
                            if (details?.isUrine) acc.urine += 1;
                            // Count stool ONLY if isStool is explicitly true
                            if (details?.isStool === true) acc.stool += 1;
                            break;
                        case 'sleep':
                            acc.sleep += details.duration || 0;
                            break;
                        case 'measurement':
                            if (details.weight) acc.weight = details.weight;
                            if (details.height) acc.height = details.height;
                            if (details.temperature) acc.temperature = details.temperature;
                            break;
                        default:
                            break;
                    }
                    return acc;
                }, {
                    date: label,
                    label: label,
                    feeding: 0,
                    milk: 0,
                    solid: 0,
                    feedingAmount: 0,
                    solidAmount: 0,
                    juiceAmount: 0,
                    r1Amount: 0,
                    otherDrinkAmount: 0,
                    diaper: 0,
                    urine: 0,
                    stool: 0,
                    sleep: 0,
                    weight: undefined,
                    height: undefined,
                    temperature: undefined
                } as ChartData);
                
                data.push(weekSummary);
            }
        } else if (filter.period === 'month') {
            // Last N months (but not before birth date)
            let monthsToShow = filter.count || 12;
            
            if (birthDate) {
                const monthsSinceBirth = Math.floor((today.getTime() - birthDate.getTime()) / (1000 * 60 * 60 * 24 * 30)) + 1;
                monthsToShow = Math.min(monthsToShow, monthsSinceBirth);
            }
            
            for (let i = monthsToShow - 1; i >= 0; i--) {
                const dateStart = new Date(today);
                dateStart.setMonth(dateStart.getMonth() - i);
                dateStart.setDate(1);
                dateStart.setHours(0, 0, 0, 0);
                
                // Skip if month is before birth date
                if (birthDate) {
                    const monthStart = new Date(dateStart);
                    if (monthStart < birthDate) {
                        // If this month contains birth date, start from birth date
                        const monthEnd = new Date(dateStart);
                        monthEnd.setMonth(monthEnd.getMonth() + 1);
                        monthEnd.setDate(0);
                        
                        if (birthDate <= monthEnd) {
                            dateStart.setTime(birthDate.getTime());
                        } else {
                            continue; // Skip this month entirely
                        }
                    }
                }
                
                const dateEnd = new Date(dateStart);
                dateEnd.setMonth(dateEnd.getMonth() + 1);
                dateEnd.setDate(0);
                dateEnd.setHours(23, 59, 59, 999);
                
                const label = dateStart.toLocaleDateString(locale, { month: 'short' });
                
                // Filter and process activities
                const periodActivities = activities.filter(activity => {
                    const activityDate = new Date(activity.timestamp);
                    return activityDate >= dateStart && activityDate <= dateEnd;
                });
                
                const monthSummary = periodActivities.reduce((acc, activity) => {
                    const activityType = activity.type as string;
                    const details = activity.details as any;
                    switch (activityType) {
                        case 'feeding':
                            acc.feeding += 1;
                            if (details.foodType === 'solid') {
                                acc.solid += 1;
                                acc.solidAmount += details.amount || 0;
                            } else {
                                acc.milk += 1;
                                acc.feedingAmount += details.amount || 0;
                            }
                            break;
                        case 'juice': {
                            const ml = Number(details?.amount) || 0;
                            const kind = drinkKindOf(details);
                            if (kind === 'r1') acc.r1Amount += ml;
                            else if (kind === 'other') acc.otherDrinkAmount += ml;
                            else acc.juiceAmount += ml;
                            break;
                        }
                        case 'diaper':
                        case 'diaperChange':
                            acc.diaper += 1;
                            if (details?.isUrine) acc.urine += 1;
                            // Count stool ONLY if isStool is explicitly true
                            if (details?.isStool === true) acc.stool += 1;
                            break;
                        case 'sleep':
                            acc.sleep += details.duration || 0;
                            break;
                        case 'measurement':
                            if (details.weight) acc.weight = details.weight;
                            if (details.height) acc.height = details.height;
                            if (details.temperature) acc.temperature = details.temperature;
                            break;
                        default:
                            break;
                    }
                    return acc;
                }, {
                    date: label,
                    label: label,
                    feeding: 0,
                    milk: 0,
                    solid: 0,
                    feedingAmount: 0,
                    solidAmount: 0,
                    juiceAmount: 0,
                    r1Amount: 0,
                    otherDrinkAmount: 0,
                    diaper: 0,
                    urine: 0,
                    stool: 0,
                    sleep: 0,
                    weight: undefined,
                    height: undefined,
                    temperature: undefined
                } as ChartData);
                
                data.push(monthSummary);
            }
        } else {
            // Range: custom date range (but not before birth date)
            const start = new Date(filter.startDate);
            const end = new Date(filter.endDate);
            
            // Adjust start date if it's before birth date
            const actualStart = birthDate && start < birthDate ? new Date(birthDate) : start;
            const diffDays = Math.floor((end.getTime() - actualStart.getTime()) / (1000 * 60 * 60 * 24));
            
            for (let i = 0; i <= Math.min(diffDays, 30); i++) {
                const dateStart = new Date(actualStart);
                dateStart.setDate(dateStart.getDate() + i);
                dateStart.setHours(0, 0, 0, 0);
                
                // Skip if before birth date
                if (birthDate && dateStart < birthDate) continue;
                
                const dateEnd = new Date(dateStart);
                dateEnd.setHours(23, 59, 59, 999);
                
                const label = dateStart.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
                
                // Filter and process activities
                const periodActivities = activities.filter(activity => {
                    const activityDate = new Date(activity.timestamp);
                    return activityDate >= dateStart && activityDate <= dateEnd;
                });
                
                const daySummary = periodActivities.reduce((acc, activity) => {
                    const activityType = activity.type as string;
                    const details = activity.details as any;
                    switch (activityType) {
                        case 'feeding':
                            acc.feeding += 1;
                            if (details.foodType === 'solid') {
                                acc.solid += 1;
                                acc.solidAmount += details.amount || 0;
                            } else {
                                acc.milk += 1;
                                acc.feedingAmount += details.amount || 0;
                            }
                            break;
                        case 'juice': {
                            const ml = Number(details?.amount) || 0;
                            const kind = drinkKindOf(details);
                            if (kind === 'r1') acc.r1Amount += ml;
                            else if (kind === 'other') acc.otherDrinkAmount += ml;
                            else acc.juiceAmount += ml;
                            break;
                        }
                        case 'diaper':
                        case 'diaperChange':
                            acc.diaper += 1;
                            if (details?.isUrine) acc.urine += 1;
                            // Count stool ONLY if isStool is explicitly true
                            if (details?.isStool === true) acc.stool += 1;
                            break;
                        case 'sleep':
                            acc.sleep += details.duration || 0;
                            break;
                        case 'measurement':
                            if (details.weight) acc.weight = details.weight;
                            if (details.height) acc.height = details.height;
                            if (details.temperature) acc.temperature = details.temperature;
                            break;
                        default:
                            break;
                    }
                    return acc;
                }, {
                    date: label,
                    label: label,
                    feeding: 0,
                    milk: 0,
                    solid: 0,
                    feedingAmount: 0,
                    solidAmount: 0,
                    juiceAmount: 0,
                    r1Amount: 0,
                    otherDrinkAmount: 0,
                    diaper: 0,
                    urine: 0,
                    stool: 0,
                    sleep: 0,
                    weight: undefined,
                    height: undefined,
                    temperature: undefined
                } as ChartData);
                
                data.push(daySummary);
            }
        }
        
        return data;
    }, [activities, filter, baby?.birthDate, t, locale]);

    // Calculate aggregates for summary cards
    const totalMilk = useMemo(() => {
        return chartData.reduce((sum, day) => sum + day.feedingAmount, 0);
    }, [chartData]);

    const totalSolid = useMemo(() => {
        return chartData.reduce((sum, day) => sum + day.solidAmount, 0);
    }, [chartData]);

    // Juice, R1 and other drinks over the period; never added to the milk total.
    const drinkTotals = useMemo(() => chartData.reduce((sum, day) => ({
        juice: sum.juice + day.juiceAmount,
        r1: sum.r1 + day.r1Amount,
        other: sum.other + day.otherDrinkAmount
    }), { juice: 0, r1: 0, other: 0 }), [chartData]);
    // Only the drinks drunk in this period get a total and a line on the nutrition chart.
    const drinkSeries = useMemo(() => DRINK_SERIES.filter(({ kind }) => drinkTotals[kind] > 0), [drinkTotals]);

    const totalSleep = useMemo(() => {
        return chartData.reduce((sum, day) => sum + day.sleep, 0);
    }, [chartData]);

    const sleepAnalytics = useMemo(
        () => calculateSleepAnalytics(activities || [], chartData.map((d) => d.date), totalSleep),
        [activities, chartData, totalSleep]
    );

    // Compute slider limits based on baby's birth date so user cannot select ranges before birth
    const sliderLimits = useMemo(() => {
        const today = new Date();
        if (!baby?.birthDate) {
            return { dayMax: 90, weekMax: 52, monthMax: 36 };
        }
        const birth = new Date(baby.birthDate);
        const daysSinceBirth = Math.max(1, Math.floor((today.getTime() - birth.getTime()) / (1000 * 60 * 60 * 24)) + 1);
        const weeksSinceBirth = Math.max(1, Math.floor(daysSinceBirth / 7));
        const monthsSinceBirth = Math.max(1, Math.floor((today.getTime() - birth.getTime()) / (1000 * 60 * 60 * 24 * 30)) + 1);

        return {
            dayMax: Math.min(90, daysSinceBirth),
            weekMax: Math.min(52, weeksSinceBirth),
            monthMax: Math.min(36, monthsSinceBirth)
        };
    }, [baby?.birthDate]);

    // Clamp filter.count to the computed slider max when period or birthDate changes
    useEffect(() => {
        const maxForPeriod = filter.period === 'day' ? sliderLimits.dayMax : filter.period === 'week' ? sliderLimits.weekMax : sliderLimits.monthMax;
        if ((filter.count || 0) > maxForPeriod) {
            setFilter(prev => ({ ...prev, count: maxForPeriod }));
        }
    }, [filter.period, sliderLimits.dayMax, sliderLimits.weekMax, sliderLimits.monthMax, filter.count]);

    const handlePeriodChange = (period: 'day' | 'week' | 'month' | 'range') => {
        setFilter(prev => ({
            ...prev,
            period
        }));
    };

    const toggleChartLine = (dataKey: string) => {
        setChartVisibility(prev => ({
            ...prev,
            [dataKey]: !(prev as any)[dataKey]
        }));
    };

    if (loading) {
        return (
            <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Box sx={{ textAlign: 'center' }}>
                    <ShowChartIcon sx={{ fontSize: 48, mb: 2, color: '#13a4ec' }} />
                    <Typography color="text.primary" fontSize={16}>{t('stats.loading')}</Typography>
                </Box>
            </Box>
        );
    }

    return (
        <Box sx={{
            minHeight: '100vh',
            bgcolor: '#f6f7f8',
            p: 0
        }}>
            {/* Main Content */}
            <Box sx={{ px: { xs: 2, sm: 3 }, py: 2 }}>
                <PageHeader title={t('nav.stats')} />
                {/* Period Selector Tabs */}
                    <Box sx={{ mb: 1.5 }}>
                        <Box sx={{
                            display: 'flex',
                            gap: 0.5,
                            p: 0.5,
                            bgcolor: '#ffffff',
                            borderRadius: '999px',
                            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
                            border: '1px solid #e5e7eb'
                        }}>
                        {[
                            { key: 'day', label: t('stats.tabs.day') },
                            { key: 'week', label: t('stats.tabs.week') },
                            { key: 'month', label: t('stats.tabs.month') },
                            { key: 'range', label: t('stats.tabs.range') }
                        ].map(period => (
                            <Box
                                key={period.key}
                                onClick={() => handlePeriodChange(period.key as 'day' | 'week' | 'month' | 'range')}
                                sx={{
                                    flex: 1,
                                    py: 1,
                                    px: 2,
                                    textAlign: 'center',
                                    fontSize: '14px',
                                    fontWeight: 600,
                                    borderRadius: '999px',
                                    cursor: 'pointer',
                                    transition: 'all 0.2s',
                                    bgcolor: filter.period === period.key ? '#13a4ec' : 'transparent',
                                    color: filter.period === period.key ? '#ffffff' : '#5b6b75',
                                    '&:hover': {
                                        bgcolor: filter.period === period.key ? '#13a4ec' : 'rgba(19, 164, 236, 0.1)'
                                    }
                                }}
                            >
                                {period.label}
                            </Box>
                        ))}
                        {/* slider is shown in a dedicated card below */}
                    </Box>
                </Box>

                {/* Date Range Picker - Show when Range is selected */}
                {filter.period === 'range' && (
                    <Box sx={{ 
                        mb: 3, 
                        bgcolor: '#ffffff', 
                        borderRadius: '16px', 
                        p: 3,
                        border: '1px solid #e5e7eb',
                        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)'
                    }}>
                        <Typography sx={{ fontSize: '16px', fontWeight: 600, color: '#101c22', mb: 2 }}>
                            {t('stats.selectRange')}
                        </Typography>
                        
                        <Grid container spacing={3}>
                            {/* Start Date */}
                            <Grid item xs={12} sm={6}>
                                <Box>
                                    <Typography sx={{ fontSize: '14px', fontWeight: 500, color: '#5b6b75', mb: 1 }}>
                                        {t('stats.startDate')}
                                    </Typography>
                                    <input
                                        type="date"
                                        value={filter.startDate.toISOString().split('T')[0]}
                                        min={baby?.birthDate ? new Date(baby.birthDate).toISOString().split('T')[0] : undefined}
                                        max={filter.endDate.toISOString().split('T')[0]}
                                        onChange={(e) => {
                                            const newStartDate = new Date(e.target.value);
                                            const birthDate = baby?.birthDate ? new Date(baby.birthDate) : null;
                                            
                                            // Ensure start date is not before birth date
                                            if (birthDate && newStartDate < birthDate) {
                                                return;
                                            }
                                            
                                            setFilter({
                                                ...filter,
                                                startDate: newStartDate
                                            });
                                        }}
                                        style={{
                                            width: '100%',
                                            padding: '12px 16px',
                                            fontSize: '14px',
                                            border: '1px solid #e5e7eb',
                                            borderRadius: '12px',
                                            color: '#101c22',
                                            cursor: 'pointer'
                                        }}
                                    />
                                </Box>
                            </Grid>
                            
                            {/* End Date */}
                            <Grid item xs={12} sm={6}>
                                <Box>
                                    <Typography sx={{ fontSize: '14px', fontWeight: 500, color: '#5b6b75', mb: 1 }}>
                                        {t('stats.endDate')}
                                    </Typography>
                                    <input
                                        type="date"
                                        value={filter.endDate.toISOString().split('T')[0]}
                                        min={filter.startDate.toISOString().split('T')[0]}
                                        max={new Date().toISOString().split('T')[0]}
                                        onChange={(e) => {
                                            const newEndDate = new Date(e.target.value);
                                            setFilter({
                                                ...filter,
                                                endDate: newEndDate
                                            });
                                        }}
                                        style={{
                                            width: '100%',
                                            padding: '12px 16px',
                                            fontSize: '14px',
                                            border: '1px solid #e5e7eb',
                                            borderRadius: '12px',
                                            color: '#101c22',
                                            cursor: 'pointer'
                                        }}
                                    />
                                </Box>
                            </Grid>
                        </Grid>
                        
                        {/* Info text */}
                        <Box sx={{ mt: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
                            <InfoIcon sx={{ fontSize: 16, color: '#5b6b75', flexShrink: 0 }} />
                            <Typography sx={{ fontSize: '13px', color: '#5b6b75' }}>
                                {baby?.birthDate 
                                    ? t('stats.rangeHintFromBirth', { date: new Date(baby.birthDate).toLocaleDateString(locale, { month: 'short', day: 'numeric', year: 'numeric' }) })
                                    : t('stats.rangeHint')
                                }
                            </Typography>
                        </Box>
                    </Box>
                )}

                {/* Charts Grid */}
                {/* How many days / weeks / months the charts cover */}
                {filter.period !== 'range' && (
                    <Box sx={{ mb: 2, px: 2, py: 1, display: 'flex', alignItems: 'center', gap: 2, bgcolor: '#ffffff', borderRadius: '16px', border: '1px solid #e5e7eb' }}>
                        <Typography sx={{ fontSize: 13, fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>
                            {t('stats.displayRange')}
                        </Typography>
                        <Slider
                            size="small"
                            sx={{ flex: 1, minWidth: 0 }}
                            aria-label={t('stats.displayRange')}
                            value={filter.count || (filter.period === 'day' ? 7 : filter.period === 'week' ? 4 : 12)}
                            onChange={(_, value) => {
                                const v = Array.isArray(value) ? value[0] : (value as number);
                                setFilter(prev => ({ ...prev, count: v }));
                            }}
                            min={filter.period === 'day' ? Math.min(3, sliderLimits.dayMax) : 1}
                            max={filter.period === 'day' ? sliderLimits.dayMax : filter.period === 'week' ? sliderLimits.weekMax : sliderLimits.monthMax}
                            step={1}
                            valueLabelDisplay="auto"
                        />
                        <Typography sx={{ fontSize: 14, fontWeight: 700, color: '#101c22', minWidth: 20, textAlign: 'right' }}>
                            {filter.count || (filter.period === 'day' ? 7 : filter.period === 'week' ? 4 : 12)}
                        </Typography>
                    </Box>
                )}

                <Grid container spacing={2}>
                    {/* Daily Activities Multi-line Chart - Spans 2 columns on sm and up */}
                    <Grid item xs={12} sm={12} lg={8}>
                        <Card sx={{
                            bgcolor: '#ffffff',
                            borderRadius: '20px',
                            border: '1px solid #e5e7eb',
                            boxShadow: 'none',
                            p: 2
                        }}>
                            <Typography sx={{ fontSize: '16px', fontWeight: 600, color: '#101c22', mb: 0.5 }}>
                                {t('activities.heading')}
                            </Typography>
                            <Typography sx={{ fontSize: '14px', color: '#5b6b75', mb: 3 }}>
                                {getPeriodLabel()}
                            </Typography>

                            {/* Chart Area */}
                            <Box sx={{ minHeight: '250px', position: 'relative', mb: 2 }}>
                                <ResponsiveContainer width="100%" height={250}>
                                    <LineChart data={chartData} margin={{ top: 10, right: 20, left: -10, bottom: 5 }}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                                        <XAxis 
                                            dataKey="label" 
                                            tick={{ fontSize: 12, fontWeight: 700, fill: '#5b6b75' }}
                                            axisLine={false}
                                            tickLine={false}
                                        />
                                        <YAxis 
                                            tick={{ fontSize: 12, fill: '#5b6b75' }}
                                            axisLine={false}
                                            tickLine={false}
                                            width={35}
                                        />
                                        <Tooltip 
                                            contentStyle={{
                                                backgroundColor: '#ffffff',
                                                border: '1px solid #e5e7eb',
                                                borderRadius: '8px',
                                                fontSize: '12px'
                                            }}
                                        />
                                        {chartVisibility.milk && (
                                            <Line 
                                                type="monotone" 
                                                dataKey="milk" 
                                                name={t('feeding.milk')}
                                                stroke="#13a4ec" 
                                                strokeWidth={3}
                                                dot={false}
                                                strokeLinecap="round"
                                            />
                                        )}
                                        {chartVisibility.solid && (
                                            <Line 
                                                type="monotone" 
                                                dataKey="solid" 
                                                name={t('feeding.solid')}
                                                stroke={ACTIVITY_COLORS.solid} 
                                                strokeWidth={3}
                                                dot={false}
                                                strokeLinecap="round"
                                            />
                                        )}
                                        {chartVisibility.diaper && (
                                            <Line 
                                                type="monotone" 
                                                dataKey="diaper" 
                                                name={t('activityTypes.diaper')}
                                                stroke="#f59e0b" 
                                                strokeWidth={3}
                                                dot={false}
                                                strokeLinecap="round"
                                            />
                                        )}
                                        {chartVisibility.urine && (
                                            <Line 
                                                type="monotone" 
                                                dataKey="urine" 
                                                name={t('diaper.urine')}
                                                stroke="#10b981" 
                                                strokeWidth={3}
                                                dot={false}
                                                strokeLinecap="round"
                                            />
                                        )}
                                        {chartVisibility.stool && (
                                            <Line 
                                                type="monotone" 
                                                dataKey="stool" 
                                                name={t('diaper.stool')}
                                                stroke="#ef4444" 
                                                strokeWidth={3}
                                                dot={false}
                                                strokeLinecap="round"
                                            />
                                        )}
                                    </LineChart>
                                </ResponsiveContainer>
                            </Box>

                            {/* Legend chips toggle each line */}
                            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                                {[
                                    { key: 'milk', label: t('feeding.milk'), color: '#13a4ec' },
                                    { key: 'solid', label: t('feeding.solid'), color: ACTIVITY_COLORS.solid },
                                    { key: 'diaper', label: t('activityTypes.diaper'), color: '#f59e0b' },
                                    { key: 'urine', label: t('diaper.urine'), color: '#10b981' },
                                    { key: 'stool', label: t('diaper.stool'), color: '#ef4444' }
                                ].map(line => {
                                    const active = Boolean((chartVisibility as any)[line.key]);
                                    return (
                                        <Box
                                            component="button"
                                            type="button"
                                            key={line.key}
                                            aria-pressed={active}
                                            onClick={() => toggleChartLine(line.key)}
                                            sx={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: 0.75,
                                                px: 1.5,
                                                minHeight: 40,
                                                borderRadius: '999px',
                                                border: `1px solid ${active ? line.color : '#e5e7eb'}`,
                                                bgcolor: active ? `${line.color}14` : '#ffffff',
                                                color: active ? '#101c22' : '#94a3b8',
                                                fontSize: 13,
                                                fontWeight: 600,
                                                fontFamily: 'inherit',
                                                cursor: 'pointer'
                                            }}
                                        >
                                            <Box component="span" sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: active ? line.color : '#cbd5e1' }} />
                                            {line.label}
                                        </Box>
                                    );
                                })}
                            </Box>
                        </Card>
                    </Grid>

                    {/* Milk & Solid Intake Card */}
                    <Grid item xs={12} sm={6} lg={4}>
                        <Card sx={{
                            bgcolor: '#ffffff',
                            borderRadius: '20px',
                            border: '1px solid #e5e7eb',
                            boxShadow: 'none',
                            p: 2
                        }}>
                            <Typography sx={{ fontSize: '16px', fontWeight: 600, color: '#101c22', mb: 0.5 }}>
                                {t('stats.nutrition')}
                            </Typography>
                            <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 2.5, rowGap: 1, mb: 0.5, alignItems: 'flex-end' }}>
                                <Box>
                                    <Typography sx={{ fontSize: '24px', fontWeight: 700, color: '#13a4ec' }}>
                                        {totalMilk} ml
                                    </Typography>
                                    <Typography sx={{ fontSize: '12px', color: '#5b6b75' }}>{t('feeding.milk')}</Typography>
                                </Box>
                                <Box>
                                    <Typography sx={{ fontSize: '24px', fontWeight: 700, color: ACTIVITY_COLORS.solid }}>
                                        {totalSolid} g
                                    </Typography>
                                    <Typography sx={{ fontSize: '12px', color: '#5b6b75' }}>{t('feeding.solid')}</Typography>
                                </Box>
                            </Box>
                            {/* Juice, R1, other drinks: a group of their own, never added to milk. */}
                            {drinkSeries.length > 0 && (
                                <Box sx={{ mt: 1.5, p: 1.25, borderRadius: '12px', bgcolor: '#f8fafc', border: '1px dashed #cbd5e1' }}>
                                    <Typography sx={{ fontSize: '12px', fontWeight: 700, color: '#475569', mb: 0.5 }}>
                                        {t('stats.notMilkGroup')}
                                    </Typography>
                                    <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 2.5, rowGap: 0.5, alignItems: 'flex-end' }}>
                                        {drinkSeries.map(({ kind }) => (
                                            <Box key={kind}>
                                                <Typography sx={{ fontSize: '18px', fontWeight: 700, color: drinkColorOf({ drink: kind }) }}>
                                                    {drinkTotals[kind]} ml
                                                </Typography>
                                                <Typography sx={{ fontSize: '12px', color: '#5b6b75' }}>{t(`drinks.label.${kind}`)}</Typography>
                                            </Box>
                                        ))}
                                    </Box>
                                </Box>
                            )}
                            <Typography sx={{ fontSize: '14px', color: '#5b6b75', mt: 1, mb: 3 }}>
                                {getPeriodLabel()}
                            </Typography>

                            {/* Chart Area */}
                            <Box sx={{ minHeight: '220px' }}>
                                <ResponsiveContainer width="100%" height={220}>
                                    <AreaChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                                        <defs>
                                            <linearGradient id="colorMilk" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="0%" stopColor="#13a4ec" stopOpacity={0.2} />
                                                <stop offset="100%" stopColor="#13a4ec" stopOpacity={0} />
                                            </linearGradient>
                                            <linearGradient id="colorSolid" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="0%" stopColor={ACTIVITY_COLORS.solid} stopOpacity={0.2} />
                                                <stop offset="100%" stopColor={ACTIVITY_COLORS.solid} stopOpacity={0} />
                                            </linearGradient>
                                        </defs>
                                        <XAxis 
                                            dataKey="label" 
                                            tick={{ fontSize: 12, fontWeight: 700, fill: '#5b6b75' }}
                                            axisLine={false}
                                            tickLine={false}
                                        />
                                        <YAxis 
                                            tick={{ fontSize: 12, fill: '#5b6b75' }}
                                            axisLine={false}
                                            tickLine={false}
                                            width={35}
                                        />
                                        <Tooltip 
                                            contentStyle={{
                                                backgroundColor: '#ffffff',
                                                border: '1px solid #e5e7eb',
                                                borderRadius: '8px',
                                                fontSize: '12px'
                                            }}
                                        />
                                        <Area 
                                            type="monotone" 
                                            dataKey="feedingAmount" 
                                            stroke="#13a4ec" 
                                            strokeWidth={3}
                                            fill="url(#colorMilk)"
                                            strokeLinecap="round"
                                            name={`${t('feeding.milk')} (ml)`}
                                        />
                                        <Area 
                                            type="monotone" 
                                            dataKey="solidAmount" 
                                            stroke={ACTIVITY_COLORS.solid} 
                                            strokeWidth={3}
                                            fill="url(#colorSolid)"
                                            strokeLinecap="round"
                                            name={`${t('feeding.solid')} (g)`}
                                        />
                                        {drinkSeries.map(({ kind, dataKey }) => (
                                            <Area
                                                key={kind}
                                                type="monotone"
                                                dataKey={dataKey}
                                                stroke={drinkColorOf({ drink: kind })}
                                                strokeWidth={2}
                                                strokeDasharray="5 3"
                                                fill="none"
                                                strokeLinecap="round"
                                                name={`${t(`drinks.label.${kind}`)} (ml)`}
                                            />
                                        ))}
                                    </AreaChart>
                                </ResponsiveContainer>
                            </Box>
                            {/* Legend: milk & solid (solid lines) vs drinks that are not milk (dashed). */}
                            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 1.5, rowGap: 0.5, mt: 1 }}>
                                {[
                                    { color: '#13a4ec', label: `${t('feeding.milk')} (ml)`, dashed: false },
                                    { color: ACTIVITY_COLORS.solid, label: `${t('feeding.solid')} (g)`, dashed: false },
                                    ...drinkSeries.map(({ kind }) => ({ color: drinkColorOf({ drink: kind }), label: `${t(`drinks.label.${kind}`)} (ml)`, dashed: true }))
                                ].map((item) => (
                                    <Box key={item.label} sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                        <Box sx={{ width: 16, borderTop: `3px ${item.dashed ? 'dashed' : 'solid'} ${item.color}` }} />
                                        <Typography sx={{ fontSize: '12px', fontWeight: 600, color: '#5b6b75' }}>{item.label}</Typography>
                                    </Box>
                                ))}
                            </Box>
                        </Card>
                    </Grid>

                    {/* Sleep Analytics Card */}
                    <Grid item xs={12} sm={6} lg={4}>
                        <Card sx={{
                            bgcolor: '#ffffff',
                            borderRadius: '20px',
                            border: '1px solid #e5e7eb',
                            boxShadow: 'none',
                            p: 2
                        }}>
                            <Typography sx={{ fontSize: '16px', fontWeight: 600, color: '#101c22', mb: 0.5 }}>
                                {t('stats.sleepAnalysis')}
                            </Typography>
                            <Box sx={{ display: 'flex', gap: 3, mb: 1, mt: 2 }}>
                                <Box>
                                    <Typography sx={{ fontSize: '12px', color: '#5b6b75', mb: 0.5 }}>
                                        {t('stats.avgSleep')}
                                    </Typography>
                                    <Typography sx={{ fontSize: '20px', fontWeight: 600, color: '#101c22' }}>
                                        {sleepAnalytics.avgTotalSleep}
                                    </Typography>
                                </Box>
                                <Box>
                                    <Typography sx={{ fontSize: '12px', color: '#5b6b75', mb: 0.5 }}>
                                        {t('stats.longestStretch')}
                                    </Typography>
                                    <Typography sx={{ fontSize: '20px', fontWeight: 600, color: '#101c22' }}>
                                        {sleepAnalytics.longestStretch}
                                    </Typography>
                                </Box>
                                <Box>
                                    <Typography sx={{ fontSize: '12px', color: '#5b6b75', mb: 0.5 }}>
                                        {t('stats.nightWakings')}
                                    </Typography>
                                    <Typography sx={{ fontSize: '20px', fontWeight: 600, color: '#101c22' }}>
                                        {t('stats.perNight', { count: sleepAnalytics.avgNightWakings })}
                                    </Typography>
                                </Box>
                            </Box>
                            <Typography sx={{ fontSize: '14px', color: '#5b6b75', mb: 3 }}>
                                {getPeriodLabel()} - {t('stats.totalHours', { count: Math.floor(totalSleep / 60) })}
                            </Typography>

                            {/* Chart Area */}
                            <Box sx={{ minHeight: '220px' }}>
                                <ResponsiveContainer width="100%" height={220}>
                                    <AreaChart data={chartData} margin={{ top: 10, right: 20, left: -10, bottom: 5 }}>
                                        <defs>
                                            <linearGradient id="colorSleep" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="0%" stopColor={ACTIVITY_COLORS.sleep} stopOpacity={0.25} />
                                                <stop offset="100%" stopColor={ACTIVITY_COLORS.sleep} stopOpacity={0} />
                                            </linearGradient>
                                        </defs>
                                        <XAxis 
                                            dataKey="label" 
                                            tick={{ fontSize: 12, fontWeight: 700, fill: '#5b6b75' }}
                                            axisLine={false}
                                            tickLine={false}
                                        />
                                        <Tooltip 
                                            contentStyle={{
                                                backgroundColor: '#ffffff',
                                                border: '1px solid #e5e7eb',
                                                borderRadius: '8px',
                                                fontSize: '12px'
                                            }}
                                        />
                                        <Area 
                                            type="monotone" 
                                            dataKey="sleep" 
                                            name={t('stats.sleepMinutes')}
                                            stroke={ACTIVITY_COLORS.sleep} 
                                            strokeWidth={3}
                                            fill="url(#colorSleep)"
                                            strokeLinecap="round"
                                        />
                                    </AreaChart>
                                </ResponsiveContainer>
                            </Box>
                        </Card>
                    </Grid>

                    {/* Growth Chart Card - Replaces old Weight & Height */}
                    {baby && (
                        <Grid item xs={12} lg={8}>
                            <Card sx={{
                                bgcolor: '#ffffff',
                                borderRadius: '20px',
                                border: '1px solid #e5e7eb',
                                boxShadow: 'none',
                                p: 2
                            }}>
                                <Typography sx={{ fontSize: '16px', fontWeight: 600, color: '#101c22', mb: 2 }}>
                                    {t('stats.growthChart')}
                                </Typography>
                                <GrowthChart baby={baby} activities={activities} />
                            </Card>
                        </Grid>
                    )}
                </Grid>
            </Box>
        </Box>
    );
};

export default StatsPage;