import { ArrayMaxSize, IsArray, IsBoolean, IsString, MaxLength } from 'class-validator';

/** The shapes only; learningPathProblem checks the rest and says what is wrong in plain words. */
export class UpdateLearningPathDto {
  @IsString() @MaxLength(1000) title!: string;
  @IsString() @MaxLength(2000) summary!: string;
  @IsString() @MaxLength(50_000) body!: string;
  @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) @MaxLength(120, { each: true }) courses!: string[];
  @IsBoolean() published!: boolean;
}

export class CreateLearningPathDto extends UpdateLearningPathDto {
  @IsString() @MaxLength(200) slug!: string;
}
