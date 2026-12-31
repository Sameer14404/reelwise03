import React from 'react';
import {
  ArrowDown, ArrowUp, Atom, BatteryFull, Bike, BookOpen, Brain, Building2, Calculator, Calendar, Camera, Car, ChartColumn,
  Check, CircuitBoard, Clock, Cloud, CloudRain, Code, Cpu, Database, Dna, Droplet, Eye, Factory, Flame, FlaskConical,
  Globe, GraduationCap, HardDrive, Heart, House, IndianRupee, Key, Landmark, Laptop, Leaf, Lightbulb, Lock, Magnet, Mail,
  Microscope, Moon, Mountain, Music, Pencil, Plane, Plug, Recycle, Rocket, Router, Scale, Search, Server, Settings,
  ShoppingCart, Smartphone, Snowflake, Sprout, Star, Sun, Target, Thermometer, TreePine, TriangleAlert, User, Users,
  Utensils, Waves, Wifi, Wind, X, Zap, type LucideIcon,
} from 'lucide-react';
import type { IconName } from '../contracts/icons';

const ICONS: Record<IconName, LucideIcon> = {
  sun: Sun, moon: Moon, cloud: Cloud, rain: CloudRain, snow: Snowflake, droplet: Droplet, waves: Waves, mountain: Mountain,
  leaf: Leaf, tree: TreePine, sprout: Sprout, wind: Wind, flame: Flame, thermometer: Thermometer, globe: Globe, zap: Zap,
  battery: BatteryFull, plug: Plug, lightbulb: Lightbulb, magnet: Magnet, atom: Atom, microscope: Microscope,
  flask: FlaskConical, dna: Dna, heart: Heart, brain: Brain, eye: Eye, person: User, people: Users, home: House,
  factory: Factory, building: Building2, car: Car, bike: Bike, plane: Plane, rocket: Rocket, phone: Smartphone,
  laptop: Laptop, server: Server, database: Database, memory: CircuitBoard, cpu: Cpu, disk: HardDrive, wifi: Wifi,
  router: Router, code: Code, lock: Lock, key: Key, search: Search, book: BookOpen, school: GraduationCap, pencil: Pencil,
  calculator: Calculator, chart: ChartColumn, money: IndianRupee, bank: Landmark, cart: ShoppingCart, clock: Clock,
  calendar: Calendar, gear: Settings, target: Target, scale: Scale, food: Utensils, music: Music, camera: Camera, mail: Mail,
  recycle: Recycle, 'arrow-up': ArrowUp, 'arrow-down': ArrowDown, check: Check, cross: X, warning: TriangleAlert, star: Star,
};

export const SceneIcon: React.FC<{ name: IconName; size: number; color: string }> = ({ name, size, color }) => {
  const Drawing = ICONS[name];
  return <Drawing size={size} color={color} strokeWidth={1.75} style={{ flexShrink: 0 }} />;
};
