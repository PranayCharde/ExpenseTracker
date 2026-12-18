import React, { useEffect } from 'react';
import { motion, useSpring, useTransform } from 'framer-motion';
import Card from './Card';

/**
 * Staggered container for metric grids and lists
 */
export const StaggerContainer = ({ children, className = '', delay = 0 }) => (
  <motion.div
    initial="hidden"
    animate="visible"
    variants={{
      hidden: { opacity: 0 },
      visible: {
        opacity: 1,
        transition: {
          delayChildren: delay,
          staggerChildren: 0.06,
        },
      },
    }}
    className={className}
  >
    {children}
  </motion.div>
);

/**
 * Individual staggered item with smooth spring fade-up
 */
export const StaggerItem = ({ children, className = '' }) => (
  <motion.div
    variants={{
      hidden: { opacity: 0, y: 14 },
      visible: {
        opacity: 1,
        y: 0,
        transition: {
          type: 'spring',
          stiffness: 320,
          damping: 26,
        },
      },
    }}
    className={className}
  >
    {children}
  </motion.div>
);

/**
 * Interactive Card with subtle spring lift on hover
 */
export const MotionCard = ({ children, className = '', ...props }) => (
  <motion.div
    whileHover={{ y: -3, transition: { type: 'spring', stiffness: 400, damping: 25 } }}
    whileTap={{ scale: 0.99 }}
    className="h-full"
  >
    <Card className={className} {...props}>
      {children}
    </Card>
  </motion.div>
);

/**
 * Smooth spring-animated numeric display (great for switching months or live updates)
 */
export const AnimatedNumber = ({ value = 0, formatter }) => {
  const spring = useSpring(value, {
    mass: 0.8,
    stiffness: 120,
    damping: 18,
  });

  useEffect(() => {
    spring.set(value);
  }, [value, spring]);

  const display = useTransform(spring, (latest) =>
    formatter ? formatter(latest) : Math.round(latest).toLocaleString()
  );

  return <motion.span>{display}</motion.span>;
};

/**
 * Smooth animated progress bar for budgets & goals
 */
export const AnimatedProgressBar = ({ percent = 0, className = '', barClassName = '' }) => {
  const clamped = Math.min(Math.max(percent, 0), 100);
  return (
    <div className={className}>
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${clamped}%` }}
        transition={{ type: 'spring', stiffness: 110, damping: 20 }}
        className={barClassName}
      />
    </div>
  );
};

