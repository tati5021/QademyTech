import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';

/** The shapes only; skillTestProblem and careerTrackProblem check the rest and say what is wrong in plain words. */
class QuestionDto {
  @IsString() @MaxLength(5000) question!: string;
  @IsOptional() @IsString() @MaxLength(500) topic!: string | null;
  @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(2000, { each: true }) options!: string[];
  @IsArray() @ArrayMaxSize(20) @IsInt({ each: true }) answer!: number[];
}
class LevelDto {
  @IsInt() from!: number;
  @IsString() @MaxLength(500) name!: string;
  @IsString() @MaxLength(3000) advice!: string;
  @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(120, { each: true }) courses!: string[];
}
export class UpdateSkillTestDto {
  @IsIn(['SKILL', 'PLACEMENT']) kind!: 'SKILL' | 'PLACEMENT';
  @IsString() @MaxLength(1000) title!: string;
  @IsString() @MaxLength(2000) summary!: string;
  @IsArray() @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => QuestionDto) questions!: QuestionDto[];
  @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => LevelDto) levels!: LevelDto[];
  @IsBoolean() published!: boolean;
}
export class CreateSkillTestDto extends UpdateSkillTestDto {
  @IsString() @MaxLength(200) slug!: string;
}

class ItemDto {
  @IsOptional() @IsString() @MaxLength(40) id!: string;
  @IsString() @MaxLength(2000) title!: string;
  @IsString() @MaxLength(20_000) text!: string;
}
export class UpdateCareerTrackDto {
  @IsString() @MaxLength(1000) title!: string;
  @IsString() @MaxLength(2000) summary!: string;
  @IsString() @MaxLength(50_000) body!: string;
  @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) @MaxLength(120, { each: true }) paths!: string[];
  @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => ItemDto) projects!: ItemDto[];
  @IsArray() @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => ItemDto) interview!: ItemDto[];
  @IsOptional() @IsString() @MaxLength(120) test!: string | null;
  @IsBoolean() published!: boolean;
}
export class CreateCareerTrackDto extends UpdateCareerTrackDto {
  @IsString() @MaxLength(200) slug!: string;
}
