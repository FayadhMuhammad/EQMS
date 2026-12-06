<?php

namespace App\Services;

use InvalidArgumentException;

class NumberWords
{
    private const ONES = [
        0 => 'ZERO',
        1 => 'ONE',
        2 => 'TWO',
        3 => 'THREE',
        4 => 'FOUR',
        5 => 'FIVE',
        6 => 'SIX',
        7 => 'SEVEN',
        8 => 'EIGHT',
        9 => 'NINE',
        10 => 'TEN',
        11 => 'ELEVEN',
        12 => 'TWELVE',
        13 => 'THIRTEEN',
        14 => 'FOURTEEN',
        15 => 'FIFTEEN',
        16 => 'SIXTEEN',
        17 => 'SEVENTEEN',
        18 => 'EIGHTEEN',
        19 => 'NINETEEN',
    ];

    private const TENS = [
        2 => 'TWENTY',
        3 => 'THIRTY',
        4 => 'FORTY',
        5 => 'FIFTY',
        6 => 'SIXTY',
        7 => 'SEVENTY',
        8 => 'EIGHTY',
        9 => 'NINETY',
    ];

    public static function toWords(int $number): string
    {
        if ($number < 0 || $number > 999) {
            throw new InvalidArgumentException('NumberWords supports integers from 0 to 999.');
        }

        if ($number < 20) {
            return self::ONES[$number];
        }

        if ($number < 100) {
            $tens = self::TENS[intdiv($number, 10)];
            $ones = $number % 10;

            return $ones === 0 ? $tens : $tens.'-'.self::ONES[$ones];
        }

        $hundreds = intdiv($number, 100);
        $remainder = $number % 100;
        $words = self::ONES[$hundreds].' HUNDRED';

        return $remainder === 0 ? $words : $words.' '.self::toWords($remainder);
    }
}
