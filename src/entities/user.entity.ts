import { Entity, Column, OneToMany } from 'typeorm';
import { Expose } from 'class-transformer';
import { BaseEntity } from './base.entity';
import { Session } from './session.entity';

@Entity('users')
export class User extends BaseEntity {
  @Column({ length: 100 })
  @Expose()
  name: string;

  @Column({ unique: true })
  @Expose()
  email: string;

  @Column({ nullable: true })
  @Expose()
  age: number;

  // Authentication fields
  @Column({ nullable: true })
  password: string; // bcrypt hashed

  @Column({ default: true })
  @Expose()
  isActive: boolean;

  @Column({ nullable: true })
  lastLoginAt: Date;

  @Column({ default: 0 })
  loginAttempts: number;

  @Column({ nullable: true })
  lockedUntil: Date;

  // Relationships
  @OneToMany(() => Session, (session) => session.user)
  sessions: Session[];
}
